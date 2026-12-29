using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using MolkEJam.Api.Data;
using MolkEJam.Api.Services;
using StackExchange.Redis;
using Xunit;

namespace MolkEJam.Api.Tests;

public sealed class DashboardAndInfrastructureIntegrationTests
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true
    };

    private static async Task<(HttpClient Client, string UserId, string AccessToken)> CreateAuthenticatedGuestAsync(
        ApiTestFactory factory,
        string displayName = "رستمِ داشبورد")
    {
        var client = factory.CreateClient();
        var loginResp = await client.PostAsJsonAsync("/api/auth/guest", new
        {
            deviceId = $"dev-{Guid.NewGuid():N}",
            displayName
        });
        loginResp.EnsureSuccessStatusCode();
        var auth = await loginResp.Content.ReadFromJsonAsync<AuthTokenResponse>(JsonOpts);
        Assert.NotNull(auth);

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.AccessToken);
        return (client, auth.UserId, auth.AccessToken);
    }

    [Fact]
    public async Task GetDashboard_Unauthenticated_Returns401()
    {
        await using var factory = new ApiTestFactory();
        var client = factory.CreateClient();

        var resp = await client.GetAsync("/api/dashboard");
        Assert.Equal(HttpStatusCode.Unauthorized, resp.StatusCode);
    }

    [Fact]
    public async Task GetDashboard_Authenticated_ReturnsCompleteAggregatedSnapshot()
    {
        await using var factory = new ApiTestFactory();
        var (client, userId, _) = await CreateAuthenticatedGuestAsync(factory, "سهرابِ تالار");

        // Lock 4 starter heroes
        var startersResp = await client.PostAsJsonAsync("/api/profile/starter-heroes", new
        {
            heroIds = new[] { "rakhsh", "bazuband", "jam", "siavash" }
        });
        startersResp.EnsureSuccessStatusCode();

        // Credit wallet balances so we verify non-zero aggregated values
        var goldResp = await client.PostAsJsonAsync("/api/wallet/credit", new
        {
            currency = "treasury_gold",
            amount = 250,
            idempotencyKey = $"dash-gold-{Guid.NewGuid():N}",
            reason = "test_dashboard_seed"
        });
        goldResp.EnsureSuccessStatusCode();

        var gemResp = await client.PostAsJsonAsync("/api/wallet/credit", new
        {
            currency = "farrah_gems",
            amount = 40,
            idempotencyKey = $"dash-gem-{Guid.NewGuid():N}",
            reason = "test_dashboard_seed"
        });
        gemResp.EnsureSuccessStatusCode();

        // Send a notification so unreadNotificationCount is non-zero
        var notifications = factory.Services.GetRequiredService<INotificationService>();
        await notifications.SendAsync(userId, "system", "خوش آمدی", "تالار فرماندهی آماده است.");

        // Single aggregated GET /api/dashboard call
        var resp = await client.GetAsync("/api/dashboard");
        Assert.Equal(HttpStatusCode.OK, resp.StatusCode);

        var snapshot = await resp.Content.ReadFromJsonAsync<DashboardSnapshotDto>(JsonOpts);
        Assert.NotNull(snapshot);

        Assert.Equal(userId, snapshot!.Profile.UserId);
        Assert.Equal("سهرابِ تالار", snapshot.Profile.DisplayName);
        Assert.True(snapshot.Profile.StartersLocked);
        Assert.Equal(4, snapshot.Profile.UnlockedHeroIds.Count);

        Assert.Equal(250, snapshot.Wallet.TreasuryGold);
        Assert.Equal(40, snapshot.Wallet.FarrahGems);

        Assert.NotNull(snapshot.League);
        Assert.Equal(userId, snapshot.League!.UserId);
        Assert.Equal(1000, snapshot.League.Mmr);

        Assert.NotNull(snapshot.LeaderboardTop);
        Assert.Contains(snapshot.LeaderboardTop, e => e.UserId == userId);

        Assert.NotNull(snapshot.Season);
        Assert.Equal(50, snapshot.Season!.TotalTiers);

        Assert.NotNull(snapshot.DailyQuests);
        Assert.Equal(3, snapshot.DailyQuests!.Quests.Count);
        Assert.Equal(1, snapshot.DailyQuests.RerollsRemaining);

        Assert.NotNull(snapshot.AchievementsSummary);
        Assert.True(snapshot.AchievementsSummary!.TotalCount > 0);
        Assert.NotNull(snapshot.AchievementsSummary.PinnedAchievementIds);
        Assert.NotNull(snapshot.AchievementsSummary.PinnedAchievements);

        Assert.NotNull(snapshot.Chests);
        Assert.NotNull(snapshot.Chests.FreeChest);

        Assert.NotNull(snapshot.ActiveEvent);
        Assert.True(snapshot.ActiveEvent.Active);
        Assert.NotNull(snapshot.ActiveEvent.Event);

        Assert.NotNull(snapshot.Campaign);
        Assert.Equal(7, snapshot.Campaign.TotalChapters);
        Assert.Equal(7, snapshot.Campaign.Chapters.Count);

        Assert.NotNull(snapshot.HeroStats);
        Assert.Equal(10, snapshot.HeroStats!.Heroes.Count);

        Assert.NotNull(snapshot.WeeklyFarrah);
        Assert.Equal(7, snapshot.WeeklyFarrah.Days.Count);

        Assert.NotNull(snapshot.TreasurySummary);
        Assert.True(snapshot.TreasurySummary!.TotalCount >= 80);
        Assert.True(snapshot.TreasurySummary.OwnedCount >= 4);
        Assert.Equal("theme_lapis", snapshot.TreasurySummary.Loadout.EquippedThemeId);
        Assert.Equal("lapis", snapshot.TreasurySummary.EquippedThemeVariant);
        Assert.NotNull(snapshot.TreasurySummary.PinnedRelics);

        Assert.Equal(1, snapshot.UnreadNotificationCount);
    }

    [Fact]
    public async Task ProviderConfiguration_DefaultTestingConfig_UsesSqliteAndInMemoryStores()
    {
        await using var factory = new ApiTestFactory();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        Assert.Equal("Microsoft.EntityFrameworkCore.Sqlite", db.Database.ProviderName);
        Assert.IsType<InMemoryLeaderboardStore>(factory.Services.GetRequiredService<ILeaderboardStore>());
        Assert.IsType<InMemoryMatchmakingQueueStore>(factory.Services.GetRequiredService<IMatchmakingQueueStore>());
        Assert.IsType<InMemoryPresenceStore>(factory.Services.GetRequiredService<IPresenceStore>());
        Assert.IsType<InMemoryRateLimitStore>(factory.Services.GetRequiredService<IRateLimitStore>());
    }

    [Theory]
    [InlineData("Postgres", "Host=localhost;Port=5432;Database=molkejam;Username=postgres;Password=secret")]
    [InlineData("", "Host=db.internal;Port=5432;Database=molkejam;Username=app;Password=secret")]
    [InlineData("", "postgres://app:secret@db.internal:5432/molkejam")]
    public async Task ProviderConfiguration_PostgresAndRedisConfig_RegistersNpgsqlAndRedisAdapters(
        string explicitProvider,
        string connectionString)
    {
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Production");
            builder.UseSetting("Jwt:SigningKey", "Test-Production-Signing-Key-With-At-Least-32-Characters-2026!");
            builder.UseSetting("Database:Provider", explicitProvider);
            builder.UseSetting("Database:AutoMigrateOnStartup", "false");
            builder.UseSetting("ConnectionStrings:Default", connectionString);
            builder.UseSetting("ConnectionStrings:Redis", "127.0.0.1:6399,abortConnect=false,connectTimeout=100");
            builder.ConfigureServices(services =>
            {
                services.AddSingleton<IOtpProvider>(new FakeOtpProvider());
                services.AddSingleton<IOAuthTokenVerifier>(new StubProductionOAuthVerifier());
                services.AddSingleton<IPaymentGateway>(new FakePaymentGateway());
            });
        });

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        Assert.Equal("Npgsql.EntityFrameworkCore.PostgreSQL", db.Database.ProviderName);
        Assert.NotNull(factory.Services.GetRequiredService<IConnectionMultiplexer>());
        Assert.IsType<RedisLeaderboardStore>(factory.Services.GetRequiredService<ILeaderboardStore>());
        Assert.IsType<RedisMatchmakingQueueStore>(factory.Services.GetRequiredService<IMatchmakingQueueStore>());
        Assert.IsType<RedisPresenceStore>(factory.Services.GetRequiredService<IPresenceStore>());
        Assert.IsType<RedisRateLimitStore>(factory.Services.GetRequiredService<IRateLimitStore>());
    }

    [Fact]
    public async Task InMemoryRateLimitStore_EnforcesSlidingWindowAndResetsAfterWindow()
    {
        var time = new ControllableTimeProvider(new DateTimeOffset(2026, 6, 1, 12, 0, 0, TimeSpan.Zero));
        IRateLimitStore store = new InMemoryRateLimitStore(time);
        var window = TimeSpan.FromSeconds(10);

        var r1 = await store.TryAcquireAsync("user:1:rajaz", limit: 3, window);
        time.Advance(TimeSpan.FromSeconds(1));
        var r2 = await store.TryAcquireAsync("user:1:rajaz", limit: 3, window);
        time.Advance(TimeSpan.FromSeconds(1));
        var r3 = await store.TryAcquireAsync("user:1:rajaz", limit: 3, window);
        var r4 = await store.TryAcquireAsync("user:1:rajaz", limit: 3, window);

        Assert.True(r1.Allowed);
        Assert.Equal(2, r1.Remaining);
        Assert.True(r2.Allowed);
        Assert.Equal(1, r2.Remaining);
        Assert.True(r3.Allowed);
        Assert.Equal(0, r3.Remaining);
        Assert.False(r4.Allowed);
        Assert.True(r4.RetryAfter > TimeSpan.Zero);

        // Advance past the first request's 10s window (currently at t=2s, advance 8.1s -> t=10.1s)
        time.Advance(TimeSpan.FromMilliseconds(8100));
        var r5 = await store.TryAcquireAsync("user:1:rajaz", limit: 3, window);
        Assert.True(r5.Allowed);
    }

    private sealed class StubProductionOAuthVerifier : IOAuthTokenVerifier
    {
        public Task<OAuthVerifiedIdentity?> VerifyAsync(string provider, string idToken, CancellationToken ct = default) =>
            Task.FromResult<OAuthVerifiedIdentity?>(null);
    }
}
