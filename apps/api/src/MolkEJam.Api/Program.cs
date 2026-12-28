using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.IdentityModel.Tokens;
using MolkEJam.Api.Data;
using MolkEJam.Api.Hubs;
using MolkEJam.Api.Services;
using MolkEJam.Engine;

var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();

var jwtOptions = new JwtOptions();
builder.Configuration.GetSection("Jwt").Bind(jwtOptions);
builder.Services.AddSingleton(jwtOptions);
builder.Services.AddSingleton(TimeProvider.System);

builder.Services.AddMolkEJamPersistence(builder.Configuration);
builder.Services.AddMolkEJamRealtimeStores(builder.Configuration);
if (ProductionSecurityGuard.IsDevOrTest(builder.Environment))
{
    builder.Services.AddSingleton<IOtpProvider, DevConsoleOtpProvider>();
    builder.Services.AddSingleton<IOAuthTokenVerifier, DevOAuthTokenVerifier>();
    builder.Services.AddSingleton<IPaymentGateway, DevPaymentGateway>();
}
builder.Services.AddScoped<AuthService>();
builder.Services.AddSingleton<WalletConcurrencyGate>();
builder.Services.AddScoped<IWalletLedgerService, WalletLedgerService>();
builder.Services.AddScoped<IQuestsAndAchievementsService, QuestsAndAchievementsService>();
builder.Services.AddSingleton<IMatchSettlementHook, QuestsAndAchievementsSettlementHook>();
builder.Services.AddScoped<IChestService, ChestService>();
builder.Services.AddSingleton<IMatchSettlementHook, ChestSettlementHook>();
builder.Services.AddScoped<ITreasuryService, TreasuryService>();
builder.Services.AddScoped<IMarketService, MarketService>();
builder.Services.AddScoped<CampaignService>();
builder.Services.AddSingleton<IMatchSettlementHook, CampaignSettlementHook>();
builder.Services.AddScoped<RajazService>();
builder.Services.AddScoped<LiveEventService>();
builder.Services.AddSingleton<IMatchSettlementHook, LiveEventSettlementHook>();
builder.Services.AddSignalR();
builder.Services.AddSingleton<RoomManager>();
builder.Services.AddSingleton<SpectatorBroadcastService>();
builder.Services.AddSingleton<INotificationService, NotificationService>();
builder.Services.AddSingleton<SocialService>();
builder.Services.AddSingleton<RankedLeagueService>();
builder.Services.AddSingleton<IMatchSettlementHook, RankedSettlementHook>();
builder.Services.AddScoped<ISeasonService, SeasonService>();
builder.Services.AddSingleton<IMatchSettlementHook, SeasonSettlementHook>();
builder.Services.AddScoped<TelemetryService>();
builder.Services.AddSingleton<IMatchSettlementHook, TelemetrySettlementHook>();
builder.Services.AddScoped<IDashboardService, DashboardService>();
builder.Services.AddSingleton<IMatchSettlementService, MatchSettlementService>();
builder.Services.AddSingleton<TurnTimerService>();
builder.Services.AddSingleton<RankedMatchmakingService>();
builder.Services.AddHostedService<DisconnectBotMonitor>();
builder.Services.AddHostedService<RankedMatchmakingWorker>();

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtOptions.Issuer,
            ValidateAudience = true,
            ValidAudience = jwtOptions.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtOptions.SigningKey)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30)
        };
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var accessToken = context.Request.Query["access_token"];
                var path = context.HttpContext.Request.Path;
                if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs"))
                {
                    context.Token = accessToken;
                }
                return Task.CompletedTask;
            }
        };
    });

builder.Services.AddAuthorization();

builder.Services.AddCors(opt =>
    opt.AddDefaultPolicy(p => p.SetIsOriginAllowed(_ => true).AllowAnyHeader().AllowAnyMethod().AllowCredentials()));

var app = builder.Build();

ProductionSecurityGuard.ValidateOrThrow(
    app.Environment,
    jwtOptions,
    app.Services.GetService<IOtpProvider>(),
    app.Services.GetService<IOAuthTokenVerifier>(),
    app.Services.GetService<IPaymentGateway>());

if (app.Configuration.GetValue("Database:AutoMigrateOnStartup", true))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.EnsureCreated();
}

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

// Serve Remote Asset Pack (/assets/pack/manifest.json and illustrations)
var assetPackDir = Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath, "..", "..", "..", "..", "packages", "assets", "pack"));
if (Directory.Exists(assetPackDir))
{
    app.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = new PhysicalFileProvider(assetPackDir),
        RequestPath = "/assets/pack",
        ServeUnknownFileTypes = true
    });
}

app.MapGet("/api/health", () => Results.Ok(new { status = "ok", service = "MolkEJam.Api", runtime = ".NET 11" }));
app.MapGet("/api/dashboard", async (ClaimsPrincipal user, IDashboardService dashboard, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var snapshot = await dashboard.GetSnapshotAsync(userId, ct);
    return snapshot is null ? Results.NotFound() : Results.Ok(snapshot);
}).RequireAuthorization();
app.MapGet("/api/rooms", (RoomManager rooms) => Results.Ok(rooms.ListPublicRooms()));
app.MapGet("/api/history", async (AppDbContext db) =>
    Results.Ok(await db.MatchHistory.OrderByDescending(m => m.CompletedAtUtc).Take(20).ToListAsync()));

app.MapPost("/api/auth/guest", async (GuestLoginRequest req, AuthService auth, CancellationToken ct) =>
{
    try
    {
        var result = await auth.GuestLoginAsync(req, ct);
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.MapPost("/api/auth/refresh", async (RefreshTokenRequest req, AuthService auth, CancellationToken ct) =>
{
    var result = await auth.RefreshAsync(req.RefreshToken, ct);
    return result is null ? Results.Unauthorized() : Results.Ok(result);
});

app.MapPost("/api/auth/otp/request", async (OtpRequestDto req, AuthService auth, CancellationToken ct) =>
{
    var (ok, error, rateLimited) = await auth.RequestOtpAsync(req.PhoneNumber, ct);
    if (rateLimited) return Results.Json(new { error }, statusCode: StatusCodes.Status429TooManyRequests);
    return ok ? Results.Ok(new { sent = true }) : Results.BadRequest(new { error });
});

app.MapPost("/api/auth/otp/verify", async (OtpVerifyDto req, ClaimsPrincipal user, AuthService auth, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    var result = await auth.VerifyOtpAsync(userId, req.PhoneNumber, req.Code, ct);
    return result.Error switch
    {
        AuthUpgradeError.None => Results.Ok(result.Auth),
        AuthUpgradeError.RateLimited => Results.Json(new { error = result.ErrorMessage }, statusCode: StatusCodes.Status429TooManyRequests),
        AuthUpgradeError.Conflict => Results.Conflict(new { error = result.ErrorMessage }),
        AuthUpgradeError.NotFound => Results.NotFound(new { error = result.ErrorMessage }),
        _ => Results.BadRequest(new { error = result.ErrorMessage })
    };
});

app.MapPost("/api/auth/link/oauth", async (LinkOAuthRequest req, ClaimsPrincipal user, AuthService auth, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();

    var result = await auth.LinkOAuthAsync(userId, req, ct);
    return result.Error switch
    {
        AuthUpgradeError.None => Results.Ok(result.Auth),
        AuthUpgradeError.Conflict => Results.Conflict(new { error = result.ErrorMessage }),
        AuthUpgradeError.NotFound => Results.NotFound(new { error = result.ErrorMessage }),
        _ => Results.BadRequest(new { error = result.ErrorMessage })
    };
}).RequireAuthorization();

app.MapGet("/api/heroes", () => Results.Ok(GameDataLoader.Tokens));

app.MapGet("/api/heroes/stats", async (ClaimsPrincipal user, TelemetryService telemetry, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var stats = await telemetry.GetHeroStatsAsync(userId, ct);
    return stats is null ? Results.NotFound() : Results.Ok(stats);
}).RequireAuthorization();

app.MapGet("/api/analytics/weekly-farrah", async (ClaimsPrincipal user, TelemetryService telemetry, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var analytics = await telemetry.GetWeeklyFarrahAsync(userId, ct);
    return Results.Ok(analytics);
}).RequireAuthorization();

app.MapGet("/api/profile/me", async (ClaimsPrincipal user, AuthService auth, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var profile = await auth.GetProfileAsync(userId, ct);
    return profile is null ? Results.NotFound() : Results.Ok(profile);
}).RequireAuthorization();

app.MapPost("/api/profile/starter-heroes", async (SelectStarterHeroesRequest req, ClaimsPrincipal user, AuthService auth, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();

    var result = await auth.SelectStarterHeroesAsync(userId, req.HeroIds, ct);
    return result.Error switch
    {
        StarterSelectionError.None => Results.Ok(result.Profile),
        StarterSelectionError.NotFound => Results.NotFound(new { error = result.ErrorMessage }),
        StarterSelectionError.AlreadyLocked => Results.Conflict(new { error = result.ErrorMessage }),
        _ => Results.BadRequest(new { error = result.ErrorMessage })
    };
}).RequireAuthorization();

app.MapGet("/api/wallet", async (ClaimsPrincipal user, IWalletLedgerService walletLedger, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var wallet = await walletLedger.GetWalletAsync(userId, ct);
    return wallet is null ? Results.NotFound() : Results.Ok(wallet);
}).RequireAuthorization();

app.MapGet("/api/wallet/transactions", async (int? limit, string? currency, ClaimsPrincipal user, IWalletLedgerService walletLedger, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var ledger = await walletLedger.GetLedgerAsync(userId, limit ?? 50, currency, ct);
    return ledger is null ? Results.NotFound() : Results.Ok(ledger);
}).RequireAuthorization();

app.MapGet("/api/quests", async (ClaimsPrincipal user, IQuestsAndAchievementsService qa, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await qa.GetDailyQuestsAsync(userId, ct);
    return result is null ? Results.NotFound() : Results.Ok(result);
}).RequireAuthorization();

app.MapPost("/api/quests/{id}/reroll", async (string id, ClaimsPrincipal user, IQuestsAndAchievementsService qa, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await qa.RerollDailyQuestAsync(userId, id, ct);
    return MapMetaActionResult(result);
}).RequireAuthorization();

app.MapPost("/api/quests/{id}/claim", async (string id, ClaimsPrincipal user, IQuestsAndAchievementsService qa, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await qa.ClaimDailyQuestAsync(userId, id, ct);
    return MapMetaActionResult(result);
}).RequireAuthorization();

app.MapGet("/api/achievements", async (ClaimsPrincipal user, IQuestsAndAchievementsService qa, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await qa.GetAchievementsAsync(userId, ct);
    return result is null ? Results.NotFound() : Results.Ok(result);
}).RequireAuthorization();

app.MapPost("/api/achievements/{id}/claim", async (string id, ClaimsPrincipal user, IQuestsAndAchievementsService qa, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await qa.ClaimAchievementAsync(userId, id, ct);
    return MapMetaActionResult(result);
}).RequireAuthorization();

app.MapPut("/api/achievements/pin", async (PinAchievementsRequest req, ClaimsPrincipal user, IQuestsAndAchievementsService qa, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await qa.PinAchievementsAsync(userId, req.AchievementIds, ct);
    return MapMetaActionResult(result);
}).RequireAuthorization();

app.MapGet("/api/campaign", async (ClaimsPrincipal user, CampaignService campaign, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var overview = await campaign.GetOverviewAsync(userId, ct);
    return Results.Ok(overview);
}).RequireAuthorization();

app.MapPost("/api/campaign/{chapter:int}/start", async (int chapter, StartCampaignRequest? req, ClaimsPrincipal user, CampaignService campaign, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await campaign.StartChapterAsync(userId, chapter, req?.TokenId, ct);
    return result.Error switch
    {
        CampaignStartError.None => Results.Ok(result.Response),
        CampaignStartError.ChapterLocked => Results.Json(new { error = result.ErrorMessage, code = "chapter_locked" }, statusCode: StatusCodes.Status403Forbidden),
        CampaignStartError.HeroNotOwned => Results.Json(new { error = result.ErrorMessage, code = "hero_not_owned" }, statusCode: StatusCodes.Status403Forbidden),
        CampaignStartError.UserNotFound => Results.NotFound(new { error = result.ErrorMessage, code = "user_not_found" }),
        _ => Results.BadRequest(new { error = result.ErrorMessage, code = "invalid_chapter" })
    };
}).RequireAuthorization();

if (app.Environment.IsDevelopment() || app.Environment.IsEnvironment("Testing"))
{
    app.MapPost("/api/wallet/credit", async (WalletMutationRequest req, ClaimsPrincipal user, IWalletLedgerService walletLedger, CancellationToken ct) =>
    {
        var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
        var result = await walletLedger.CreditAsync(userId, req.Currency, req.Amount, req.IdempotencyKey, req.Reason, req.ReferenceId, ct);
        return MapWalletMutationResult(result);
    }).RequireAuthorization();

    app.MapPost("/api/wallet/debit", async (WalletMutationRequest req, ClaimsPrincipal user, IWalletLedgerService walletLedger, CancellationToken ct) =>
    {
        var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
        var result = await walletLedger.DebitAsync(userId, req.Currency, req.Amount, req.IdempotencyKey, req.Reason, req.ReferenceId, ct);
        return MapWalletMutationResult(result);
    }).RequireAuthorization();

    app.MapPost("/api/treasury/grant", async (GrantCosmeticRequest req, ClaimsPrincipal user, ITreasuryService treasury, CancellationToken ct) =>
    {
        var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
        var result = await treasury.GrantCosmeticAsync(userId, req.CosmeticId, req.Source ?? "dev_grant", ct);
        return result.Success
            ? Results.Ok(result)
            : Results.BadRequest(new { error = result.ErrorMessage, code = result.ErrorCode });
    }).RequireAuthorization();
}

app.MapGet("/api/treasury", async (ClaimsPrincipal user, ITreasuryService treasury, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var overview = await treasury.GetTreasuryAsync(userId, ct);
    return overview is null ? Results.NotFound() : Results.Ok(overview);
}).RequireAuthorization();

app.MapPut("/api/treasury/loadout", async (UpdateLoadoutRequest req, ClaimsPrincipal user, ITreasuryService treasury, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await treasury.UpdateLoadoutAsync(userId, req, ct);
    return MapTreasuryActionResult(result);
}).RequireAuthorization();

app.MapGet("/api/market", async (ClaimsPrincipal user, IMarketService market, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var overview = await market.GetMarketAsync(userId, ct);
    return overview is null ? Results.NotFound() : Results.Ok(overview);
}).RequireAuthorization();

app.MapPost("/api/market/purchase", async (MarketPurchaseRequest req, ClaimsPrincipal user, IMarketService market, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await market.PurchaseDailyCosmeticAsync(userId, req, ct);
    return MapMarketActionResult(result);
}).RequireAuthorization();

app.MapPost("/api/market/iap/initiate", async (IapInitiateRequest req, ClaimsPrincipal user, IMarketService market, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await market.InitiateIapAsync(userId, req, ct);
    return MapMarketActionResult(result);
}).RequireAuthorization();

app.MapPost("/api/market/iap/verify", async (IapVerifyRequest req, ClaimsPrincipal user, IMarketService market, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await market.VerifyIapAsync(userId, req, ct);
    return MapMarketActionResult(result);
}).RequireAuthorization();

app.MapGet("/api/chests", async (ClaimsPrincipal user, IChestService chests, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var overview = await chests.GetOverviewAsync(userId, ct);
    return Results.Ok(overview);
}).RequireAuthorization();

app.MapPost("/api/chests/free/open", async (ClaimsPrincipal user, IChestService chests, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await chests.OpenFreeChestAsync(userId, ct);
    return MapChestActionResult(result);
}).RequireAuthorization();

app.MapPost("/api/chests/{id}/start", async (string id, ClaimsPrincipal user, IChestService chests, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await chests.StartVictoryChestAsync(userId, id, ct);
    return MapChestActionResult(result);
}).RequireAuthorization();

app.MapPost("/api/chests/{id}/open", async (string id, ClaimsPrincipal user, IChestService chests, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await chests.OpenVictoryChestAsync(userId, id, ct);
    return MapChestActionResult(result);
}).RequireAuthorization();

app.MapPost("/api/chests/{id}/speedup", async (string id, ClaimsPrincipal user, IChestService chests, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await chests.SpeedupVictoryChestAsync(userId, id, ct);
    return MapChestActionResult(result);
}).RequireAuthorization();

app.MapGet("/api/leaderboard", async (int? limit, string? scope, ClaimsPrincipal user, RankedLeagueService rankedLeague, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    return Results.Ok(await rankedLeague.GetLeaderboardAsync(limit ?? 50, scope ?? "global", userId, ct));
});

app.MapGet("/api/league/me", async (ClaimsPrincipal user, RankedLeagueService rankedLeague, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var status = await rankedLeague.GetLeagueMeAsync(userId, ct);
    return status is null ? Results.NotFound() : Results.Ok(status);
}).RequireAuthorization();

app.MapGet("/api/rajaz", async (ClaimsPrincipal user, RajazService rajaz, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var catalog = await rajaz.GetCatalogAsync(userId, ct);
    return catalog is null ? Results.NotFound() : Results.Ok(catalog);
}).RequireAuthorization();

app.MapPut("/api/rajaz/pins", async (UpdateRajazPinsRequest req, ClaimsPrincipal user, RajazService rajaz, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await rajaz.UpdatePinsAsync(userId, req.VerseIds, ct);
    return result.Error switch
    {
        RajazPinError.None => Results.Ok(result.Response),
        RajazPinError.UserNotFound => Results.NotFound(new { error = result.ErrorMessage, code = result.ErrorCode }),
        _ => Results.BadRequest(new { error = result.ErrorMessage, code = result.ErrorCode })
    };
}).RequireAuthorization();

app.MapGet("/api/notifications", async (int? limit, ClaimsPrincipal user, INotificationService notifications, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await notifications.GetNotificationsAsync(userId, limit ?? 50, ct);
    return Results.Ok(result);
}).RequireAuthorization();

app.MapPost("/api/notifications/read-all", async (ClaimsPrincipal user, INotificationService notifications, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await notifications.MarkAllReadAsync(userId, ct);
    return Results.Ok(result);
}).RequireAuthorization();

app.MapGet("/api/friends", async (ClaimsPrincipal user, SocialService social, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await social.GetFriendsAsync(userId, ct);
    return Results.Ok(result);
}).RequireAuthorization();

app.MapPost("/api/friends/request", async (FriendRequestDto req, ClaimsPrincipal user, SocialService social, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await social.RequestFriendByTagAsync(userId, req.PlayerTag, ct);
    return MapSocialActionResult(result);
}).RequireAuthorization();

app.MapPost("/api/friends/{id}/accept", async (string id, ClaimsPrincipal user, SocialService social, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await social.AcceptFriendRequestAsync(userId, id, ct);
    return MapSocialActionResult(result);
}).RequireAuthorization();

app.MapGet("/api/events/active", async (ClaimsPrincipal user, LiveEventService liveEvents, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var active = await liveEvents.GetActiveEventAsync(userId, ct);
    return Results.Ok(active);
}).RequireAuthorization();

app.MapPost("/api/events/{eventId}/play", async (string eventId, PlayLiveEventRequest? req, ClaimsPrincipal user, LiveEventService liveEvents, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await liveEvents.PlayEventAsync(userId, eventId, req?.TokenId, ct);
    return MapLiveEventActionResult(result);
}).RequireAuthorization();

app.MapPost("/api/events/{eventId}/milestones/{milestoneIndex:int}/claim", async (string eventId, int milestoneIndex, ClaimsPrincipal user, LiveEventService liveEvents, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await liveEvents.ClaimMilestoneAsync(userId, eventId, milestoneIndex, ct);
    return MapLiveEventActionResult(result);
}).RequireAuthorization();

app.MapGet("/api/season/current", async (ClaimsPrincipal user, ISeasonService seasons, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var overview = await seasons.GetCurrentSeasonAsync(userId, ct);
    return overview is null ? Results.NotFound() : Results.Ok(overview);
}).RequireAuthorization();

app.MapPost("/api/season/claim/{tier:int}", async (int tier, ClaimSeasonTierRequest? req, ClaimsPrincipal user, ISeasonService seasons, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await seasons.ClaimTierRewardAsync(userId, tier, req?.Track ?? "free", ct);
    return MapSeasonActionResult(result);
}).RequireAuthorization();

app.MapPost("/api/season/royal-pass/unlock", async (ClaimsPrincipal user, ISeasonService seasons, CancellationToken ct) =>
{
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
    if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
    var result = await seasons.UnlockRoyalPassAsync(userId, ct);
    return MapSeasonActionResult(result);
}).RequireAuthorization();

app.MapDefaultEndpoints();
app.MapHub<GameHub>("/hubs/game");
app.MapHub<PresenceHub>("/hubs/presence");

app.Run();

static IResult MapWalletMutationResult(WalletMutationResult result) =>
    result.Error switch
    {
        WalletMutationError.None => Results.Ok(new
        {
            wasDuplicate = result.WasDuplicate,
            wallet = result.Wallet,
            transaction = result.Transaction
        }),
        WalletMutationError.UserNotFound => Results.NotFound(new { error = result.ErrorMessage, code = "user_not_found" }),
        WalletMutationError.InsufficientBalance => Results.UnprocessableEntity(new { error = result.ErrorMessage, code = "insufficient_balance" }),
        WalletMutationError.IdempotencyConflict => Results.Conflict(new { error = result.ErrorMessage, code = "idempotency_conflict" }),
        WalletMutationError.ConcurrencyConflict => Results.Conflict(new { error = result.ErrorMessage, code = "concurrency_conflict" }),
        _ => Results.BadRequest(new { error = result.ErrorMessage, code = "invalid_input" })
    };

static IResult MapMetaActionResult<T>(MetaActionResult<T> result) =>
    result.Error switch
    {
        MetaActionError.None => Results.Ok(result.Data),
        MetaActionError.NotFound => Results.NotFound(new { error = result.ErrorMessage, code = result.Code }),
        MetaActionError.Conflict => Results.Conflict(new { error = result.ErrorMessage, code = result.Code }),
        _ => Results.BadRequest(new { error = result.ErrorMessage, code = result.Code })
    };

static IResult MapChestActionResult<T>(ChestActionResult<T> result) =>
    result.Error switch
    {
        ChestActionError.None => Results.Ok(result.Data),
        ChestActionError.NotFound => Results.NotFound(new { error = result.ErrorMessage, code = result.ErrorCode }),
        ChestActionError.InsufficientGems => Results.UnprocessableEntity(new { error = result.ErrorMessage, code = result.ErrorCode }),
        ChestActionError.NotReady or
        ChestActionError.AlreadyOpened or
        ChestActionError.NotStarted or
        ChestActionError.AlreadyStarted or
        ChestActionError.AnotherChestUnlocking or
        ChestActionError.AlreadyReady => Results.Conflict(new { error = result.ErrorMessage, code = result.ErrorCode }),
        _ => Results.BadRequest(new { error = result.ErrorMessage, code = result.ErrorCode })
    };

static IResult MapSocialActionResult<T>(SocialActionResult<T> result) =>
    result.Error switch
    {
        SocialActionError.None => Results.Ok(result.Data),
        SocialActionError.NotFound => Results.NotFound(new { error = result.ErrorMessage, code = result.Code }),
        SocialActionError.Conflict => Results.Conflict(new { error = result.ErrorMessage, code = result.Code }),
        SocialActionError.Forbidden => Results.Json(new { error = result.ErrorMessage, code = result.Code }, statusCode: StatusCodes.Status403Forbidden),
        _ => Results.BadRequest(new { error = result.ErrorMessage, code = result.Code })
    };

static IResult MapLiveEventActionResult<T>(LiveEventActionResult<T> result) =>
    result.Error switch
    {
        LiveEventActionError.None => Results.Ok(result.Value),
        LiveEventActionError.NotFound or LiveEventActionError.UserNotFound => Results.NotFound(new { error = result.ErrorMessage }),
        LiveEventActionError.Inactive => Results.Conflict(new { error = result.ErrorMessage }),
        LiveEventActionError.HeroNotOwned => Results.Json(new { error = result.ErrorMessage, code = "hero_not_owned" }, statusCode: StatusCodes.Status403Forbidden),
        _ => Results.BadRequest(new { error = result.ErrorMessage })
    };

static IResult MapTreasuryActionResult<T>(TreasuryActionResult<T> result) =>
    result.Error switch
    {
        TreasuryActionError.None => Results.Ok(result.Data),
        TreasuryActionError.NotOwned => Results.Json(new { error = result.ErrorMessage, code = result.Code }, statusCode: StatusCodes.Status403Forbidden),
        TreasuryActionError.NotFound or TreasuryActionError.UserNotFound => Results.NotFound(new { error = result.ErrorMessage, code = result.Code }),
        _ => Results.BadRequest(new { error = result.ErrorMessage, code = result.Code })
    };

static IResult MapMarketActionResult<T>(MarketActionResult<T> result) =>
    result.Error switch
    {
        MarketActionError.None => Results.Ok(result.Data),
        MarketActionError.AccountLinkRequired or MarketActionError.HeroRealMoneyOnly =>
            Results.Json(new { error = result.ErrorMessage, code = result.Code }, statusCode: StatusCodes.Status403Forbidden),
        MarketActionError.NotFound or MarketActionError.UserNotFound =>
            Results.NotFound(new { error = result.ErrorMessage, code = result.Code }),
        MarketActionError.InsufficientBalance =>
            Results.UnprocessableEntity(new { error = result.ErrorMessage, code = result.Code }),
        MarketActionError.Conflict =>
            Results.Conflict(new { error = result.ErrorMessage, code = result.Code }),
        _ => Results.BadRequest(new { error = result.ErrorMessage, code = result.Code })
    };

static IResult MapSeasonActionResult<T>(SeasonActionResult<T> result) =>
    result.Error switch
    {
        SeasonActionError.None => Results.Ok(result.Data),
        SeasonActionError.UserNotFound => Results.NotFound(new { error = result.ErrorMessage, code = result.Code }),
        SeasonActionError.RoyalPassRequired => Results.Json(new { error = result.ErrorMessage, code = result.Code }, statusCode: StatusCodes.Status403Forbidden),
        SeasonActionError.TierLocked or SeasonActionError.Conflict => Results.Conflict(new { error = result.ErrorMessage, code = result.Code }),
        SeasonActionError.InsufficientGems => Results.UnprocessableEntity(new { error = result.ErrorMessage, code = result.Code }),
        _ => Results.BadRequest(new { error = result.ErrorMessage, code = result.Code })
    };

public partial class Program;
