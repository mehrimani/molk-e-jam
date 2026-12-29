using System.Globalization;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Localization;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Localization;
using Microsoft.IdentityModel.Tokens;
using MolkEJam.Api.Data;
using MolkEJam.Api.Endpoints;
using MolkEJam.Api.Hubs;
using MolkEJam.Api.Localization;
using MolkEJam.Api.Services;

var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();

var jwtOptions = new JwtOptions();
builder.Configuration.GetSection("Jwt").Bind(jwtOptions);
builder.Services.AddSingleton(jwtOptions);
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton(JsonLocalizationStore.Default);
builder.Services.AddSingleton<IStringLocalizerFactory, JsonStringLocalizerFactory>();
builder.Services.AddLocalization();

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

var supportedUiCultures = new[] { new CultureInfo(JsonLocalizationStore.DefaultCulture) };
app.UseRequestLocalization(new RequestLocalizationOptions
{
    DefaultRequestCulture = new RequestCulture(CultureInfo.InvariantCulture, supportedUiCultures[0]),
    SupportedCultures = [CultureInfo.InvariantCulture],
    SupportedUICultures = supportedUiCultures
});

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

var enableDevEndpoints = app.Environment.IsDevelopment() || app.Environment.IsEnvironment("Testing");

app.MapDashboardEndpoints();
app.MapAuthEndpoints();
app.MapProfileEndpoints();
app.MapWalletEndpoints(enableDevEndpoints);
app.MapQuestAchievementEndpoints();
app.MapCampaignEndpoints();
app.MapTreasuryEndpoints(enableDevEndpoints);
app.MapMarketEndpoints();
app.MapChestEndpoints();
app.MapLeagueEndpoints();
app.MapRajazEndpoints();
app.MapSocialEndpoints();
app.MapLiveEventEndpoints();
app.MapSeasonEndpoints();

app.MapDefaultEndpoints();
app.MapHub<GameHub>("/hubs/game");
app.MapHub<PresenceHub>("/hubs/presence");

app.Run();

public partial class Program;
