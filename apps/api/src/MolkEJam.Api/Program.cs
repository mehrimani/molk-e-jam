using System.Globalization;
using System.Net;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Localization;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Localization;
using Microsoft.IdentityModel.Tokens;
using MolkEJam.Api.Data;
using MolkEJam.Api.Endpoints;
using MolkEJam.Api.Hubs;
using MolkEJam.Api.Localization;
using MolkEJam.Api.Middleware;
using MolkEJam.Api.Services;

var builder = WebApplication.CreateBuilder(args);

builder.WebHost.ConfigureKestrel(k => k.AddServerHeader = false);
builder.Services.Configure<HostOptions>(o => o.ShutdownTimeout = TimeSpan.FromSeconds(30));

builder.AddServiceDefaults();

var jwtOptions = new JwtOptions();
builder.Configuration.GetSection("Jwt").Bind(jwtOptions);
builder.Services.AddSingleton(jwtOptions);
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton(JsonLocalizationStore.Default);
builder.Services.AddSingleton<IStringLocalizerFactory, JsonStringLocalizerFactory>();
builder.Services.AddLocalization();

var rateLimitOptions = new RateLimitOptions();
builder.Configuration.GetSection("RateLimit").Bind(rateLimitOptions);
builder.Services.AddSingleton(rateLimitOptions);

builder.Services.AddMolkEJamPersistence(builder.Configuration);
builder.Services.AddMolkEJamRealtimeStores(builder.Configuration);

// Real readiness health checks (PostgreSQL/SQLite + Redis when configured)
var hcBuilder = builder.Services.AddHealthChecks()
    .AddCheck<DatabaseHealthCheck>("database", tags: ["ready"]);
if (!string.IsNullOrWhiteSpace(builder.Configuration.GetConnectionString("Redis")))
{
    hcBuilder.AddCheck<RedisHealthCheck>("redis", tags: ["ready"]);
}

if (ProductionSecurityGuard.IsDevOrTest(builder.Environment))
{
    builder.Services.AddSingleton<IOtpProvider, DevConsoleOtpProvider>();
    builder.Services.AddSingleton<IOAuthTokenVerifier, DevOAuthTokenVerifier>();
    builder.Services.AddSingleton<IPaymentGateway, DevPaymentGateway>();
}
else
{
    var smsOptions = new SmsOtpOptions();
    builder.Configuration.GetSection("Sms").Bind(smsOptions);
    if (!string.IsNullOrWhiteSpace(smsOptions.EndpointUrl) && !string.IsNullOrWhiteSpace(smsOptions.ApiKey))
    {
        builder.Services.AddSingleton(smsOptions);
        builder.Services.AddHttpClient<IOtpProvider, HttpSmsOtpProvider>();
    }

    var oauthOptions = new OAuthVerifierOptions();
    builder.Configuration.GetSection("OAuth").Bind(oauthOptions);
    if (oauthOptions.GoogleClientIds.Length > 0 || oauthOptions.AppleClientIds.Length > 0)
    {
        builder.Services.AddSingleton(oauthOptions);
        builder.Services.AddHttpClient<IOAuthTokenVerifier, JwksOAuthTokenVerifier>();
    }

    var paymentOptions = new PaymentGatewayOptions();
    builder.Configuration.GetSection("Payment").Bind(paymentOptions);
    var hasAnyPaymentConfig =
        !string.IsNullOrWhiteSpace(paymentOptions.ZarinpalMerchantId) ||
        !string.IsNullOrWhiteSpace(paymentOptions.CafeBazaarAccessToken) ||
        !string.IsNullOrWhiteSpace(paymentOptions.MyketAccessToken) ||
        !string.IsNullOrWhiteSpace(paymentOptions.GooglePlayAccessToken) ||
        !string.IsNullOrWhiteSpace(paymentOptions.AppleBearerToken);
    if (hasAnyPaymentConfig)
    {
        builder.Services.AddSingleton(paymentOptions);
        builder.Services.AddHttpClient<IPaymentGateway, CompositePaymentGateway>()
            .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
            {
                PooledConnectionLifetime = TimeSpan.FromMinutes(2)
            });
    }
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
builder.Services.AddSignalR(options =>
{
    options.MaximumReceiveMessageSize = 32 * 1024;
    options.KeepAliveInterval = TimeSpan.FromSeconds(15);
    options.ClientTimeoutInterval = TimeSpan.FromSeconds(30);
});
builder.Services.AddSingleton<RoomManager>();
builder.Services.AddSingleton<SpectatorBroadcastService>();
builder.Services.AddSingleton<INotificationService, NotificationService>();
builder.Services.AddScoped<IPushTokenService, PushTokenService>();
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
builder.Services.AddHostedService<RoomLifecycleService>();
builder.Services.AddHostedService<DisconnectBotMonitor>();
builder.Services.AddHostedService<RankedMatchmakingWorker>();
builder.Services.AddHostedService<SettlementOutboxWorker>();
builder.Services.AddHostedService<DatabaseCleanupWorker>();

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

var isDevOrTest = ProductionSecurityGuard.IsDevOrTest(builder.Environment);
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(opt =>
    opt.AddDefaultPolicy(p =>
    {
        if (isDevOrTest && allowedOrigins.Length == 0)
        {
            p.SetIsOriginAllowed(_ => true).AllowAnyHeader().AllowAnyMethod().AllowCredentials();
        }
        else if (allowedOrigins.Length > 0)
        {
            p.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod().AllowCredentials();
        }
    }));

var useForwardedHeaders = builder.Configuration.GetValue("ForwardedHeaders:Enabled", !isDevOrTest);
if (useForwardedHeaders)
{
    builder.Services.Configure<ForwardedHeadersOptions>(options =>
    {
        options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        var knownProxies = builder.Configuration.GetSection("ForwardedHeaders:KnownProxies").Get<string[]>() ?? [];
        foreach (var proxy in knownProxies)
        {
            if (IPAddress.TryParse(proxy, out var ip))
            {
                options.KnownProxies.Add(ip);
            }
        }
        var knownNetworks = builder.Configuration.GetSection("ForwardedHeaders:KnownNetworks").Get<string[]>() ?? [];
        foreach (var network in knownNetworks)
        {
            if (System.Net.IPNetwork.TryParse(network, out var cidr))
            {
                options.KnownIPNetworks.Add(cidr);
            }
        }
    });
}

var app = builder.Build();

ProductionSecurityGuard.ValidateOrThrow(
    app.Environment,
    jwtOptions,
    app.Services.GetService<IOtpProvider>(),
    app.Services.GetService<IOAuthTokenVerifier>(),
    app.Services.GetService<IPaymentGateway>());

if (app.Configuration.GetValue("Database:AutoMigrateOnStartup", isDevOrTest))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    if (InfrastructureExtensions.ShouldUsePostgres(app.Configuration))
    {
        await db.Database.MigrateAsync();
    }
    else
    {
        await db.Database.EnsureCreatedAsync();
    }
}

if (useForwardedHeaders)
{
    app.UseForwardedHeaders();
}

if (!isDevOrTest)
{
    app.UseHsts();
}

app.UseMiddleware<SecurityHeadersMiddleware>();

var supportedUiCultures = new[] { new CultureInfo(JsonLocalizationStore.DefaultCulture) };
app.UseRequestLocalization(new RequestLocalizationOptions
{
    DefaultRequestCulture = new RequestCulture(CultureInfo.InvariantCulture, supportedUiCultures[0]),
    SupportedCultures = [CultureInfo.InvariantCulture],
    SupportedUICultures = supportedUiCultures
});

app.UseCors();
app.UseAuthentication();
app.UseMiddleware<GlobalRateLimitMiddleware>();
app.UseAuthorization();

// Serve Remote Asset Pack (/assets/pack/manifest.json and illustrations) with explicit MIME allowlist
var serveLocalAssets = app.Configuration.GetValue("Assets:ServeLocalPack", isDevOrTest);
if (serveLocalAssets)
{
    var assetPackDir = Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath, "..", "..", "..", "..", "packages", "assets", "pack"));
    if (Directory.Exists(assetPackDir))
    {
        var contentTypes = new FileExtensionContentTypeProvider();
        contentTypes.Mappings[".webp"] = "image/webp";
        contentTypes.Mappings[".woff2"] = "font/woff2";
        app.UseStaticFiles(new StaticFileOptions
        {
            FileProvider = new PhysicalFileProvider(assetPackDir),
            RequestPath = "/assets/pack",
            ContentTypeProvider = contentTypes,
            ServeUnknownFileTypes = false
        });
    }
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
