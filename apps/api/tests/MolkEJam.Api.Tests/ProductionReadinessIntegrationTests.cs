using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using MolkEJam.Api.Data;
using MolkEJam.Api.Middleware;
using MolkEJam.Api.Services;
using MolkEJam.Engine;

namespace MolkEJam.Api.Tests;

public sealed class ProductionReadinessIntegrationTests
{
    private sealed class FakeEnv(string name) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = name;
        public string ApplicationName { get; set; } = "MolkEJam.Api";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public Microsoft.Extensions.FileProviders.IFileProvider ContentRootFileProvider { get; set; } =
            new Microsoft.Extensions.FileProviders.NullFileProvider();
    }

    private sealed class StubOAuth : IOAuthTokenVerifier
    {
        public Task<OAuthVerifiedIdentity?> VerifyAsync(string provider, string idToken, CancellationToken ct = default) =>
            Task.FromResult<OAuthVerifiedIdentity?>(null);
    }

    private sealed class StubHttpMessageHandler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> handler)
        : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            handler(request, cancellationToken);
    }

    private sealed class FlakySettlementHook : IMatchSettlementHook
    {
        public int Calls { get; private set; }
        public bool ShouldFail { get; set; } = true;

        public Task OnMatchSettledAsync(MatchSettlementContext context, CancellationToken ct = default)
        {
            Calls++;
            if (ShouldFail)
                throw new InvalidOperationException("Transient settlement failure");
            return Task.CompletedTask;
        }
    }

    [Theory]
    [InlineData(true, false, false)]
    [InlineData(false, true, false)]
    [InlineData(false, false, true)]
    public void ProductionSecurityGuard_BlocksNullProvidersInProduction(bool nullOtp, bool nullOAuth, bool nullPayment)
    {
        var env = new FakeEnv("Production");
        var jwt = new JwtOptions { SigningKey = "A-Very-Strong-Production-Signing-Key-With-At-Least-32-Chars!" };

        var ex = Assert.Throws<InvalidOperationException>(() =>
            ProductionSecurityGuard.ValidateOrThrow(
                env,
                jwt,
                nullOtp ? null : new FakeOtpProvider(),
                nullOAuth ? null : new StubOAuth(),
                nullPayment ? null : new FakePaymentGateway()));

        Assert.Contains("Production startup blocked", ex.Message);
    }

    [Fact]
    public void NormalizePostgresConnectionString_PreservesQueryParameters()
    {
        var raw = "postgres://app:p%40ss@db.internal:5433/molkejam?sslmode=Require&maxpoolsize=40&commandtimeout=30";
        var normalized = InfrastructureExtensions.NormalizePostgresConnectionString(raw);

        Assert.Contains("Host=db.internal", normalized);
        Assert.Contains("Port=5433", normalized);
        Assert.Contains("Database=molkejam", normalized);
        Assert.Contains("SSL Mode=Require", normalized, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("Maximum Pool Size=40", normalized, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("Command Timeout=30", normalized, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task HealthChecks_AndSecurityHeaders_AreServedInTesting()
    {
        await using var factory = new ApiTestFactory();
        var client = factory.CreateClient();

        var live = await client.GetAsync("/health/live");
        Assert.Equal(HttpStatusCode.OK, live.StatusCode);
        Assert.Equal("nosniff", live.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", live.Headers.GetValues("X-Frame-Options").Single());
        Assert.Equal("strict-origin-when-cross-origin", live.Headers.GetValues("Referrer-Policy").Single());

        var ready = await client.GetAsync("/health/ready");
        Assert.Equal(HttpStatusCode.OK, ready.StatusCode);
        var json = await ready.Content.ReadAsStringAsync();
        Assert.Contains("Healthy", json);
        Assert.Contains("database", json);
    }

    [Fact]
    public async Task GlobalRateLimitMiddleware_Returns429WithRetryAfter_WhenExceeded()
    {
        await using var factory = new ApiTestFactory().WithWebHostBuilder(b =>
        {
            b.UseSetting("RateLimit:Enabled", "true");
            b.UseSetting("RateLimit:GuestLoginLimitPer10Min", "2");
        });
        var client = factory.CreateClient();

        var r1 = await client.PostAsJsonAsync("/api/auth/guest", new { deviceId = "rl-1", displayName = "یک" });
        var r2 = await client.PostAsJsonAsync("/api/auth/guest", new { deviceId = "rl-2", displayName = "دو" });
        var r3 = await client.PostAsJsonAsync("/api/auth/guest", new { deviceId = "rl-3", displayName = "سه" });

        Assert.Equal(HttpStatusCode.OK, r1.StatusCode);
        Assert.Equal(HttpStatusCode.OK, r2.StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, r3.StatusCode);
        Assert.True(r3.Headers.Contains("Retry-After"));
    }

    [Fact]
    public async Task InMemoryRateLimitStore_PrunesExpiredBuckets()
    {
        var time = new ControllableTimeProvider(new DateTimeOffset(2026, 6, 1, 0, 0, 0, TimeSpan.Zero));
        var store = new InMemoryRateLimitStore(time);

        await store.TryAcquireAsync("stale:1", 5, TimeSpan.FromMinutes(1));
        await store.TryAcquireAsync("stale:2", 5, TimeSpan.FromMinutes(1));
        Assert.Equal(2, store.BucketCount);

        time.Advance(TimeSpan.FromMinutes(31));
        var removed = store.PruneIdle(time.GetUtcNow());

        Assert.Equal(2, removed);
        Assert.Equal(0, store.BucketCount);
    }

    [Fact]
    public void AccessTokenRedactor_MasksQueryParameter()
    {
        var redacted = AccessTokenRedactor.RedactPathAndQuery(
            "/hubs/game",
            new Microsoft.AspNetCore.Http.QueryString("?access_token=super-secret-jwt&id=123"));

        Assert.Equal("/hubs/game?access_token=[REDACTED]&id=123", redacted);
    }

    [Fact]
    public async Task GameCacheService_CachesAndInvalidatesWithoutRedis()
    {
        await using var factory = new ApiTestFactory();
        var cache = factory.Services.GetRequiredService<IGameCacheService>();
        var calls = 0;

        var v1 = await cache.GetOrCreateAsync("test:catalog", _ =>
        {
            calls++;
            return Task.FromResult("alpha");
        }, TimeSpan.FromMinutes(5));

        var v2 = await cache.GetOrCreateAsync("test:catalog", _ =>
        {
            calls++;
            return Task.FromResult("beta");
        }, TimeSpan.FromMinutes(5));

        Assert.Equal("alpha", v1);
        Assert.Equal("alpha", v2);
        Assert.Equal(1, calls);

        await cache.RemoveAsync("test:catalog");
        var v3 = await cache.GetOrCreateAsync("test:catalog", _ =>
        {
            calls++;
            return Task.FromResult("gamma");
        }, TimeSpan.FromMinutes(5));

        Assert.Equal("gamma", v3);
        Assert.Equal(2, calls);
    }

    [Fact]
    public async Task RoomManager_FlushAndRestore_PreservesRoomMetadata()
    {
        await using var factory = new ApiTestFactory();
        var rooms = factory.Services.GetRequiredService<RoomManager>();
        var room = rooms.CreateQuickMatchRoom(
        [
            ("u1", "رستم", "rakhsh"),
            ("u2", "سهراب", "gorz")
        ]);
        await rooms.PersistRoomAsync(room);

        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var snapshot = await db.Rooms.FindAsync(room.RoomCode);
        Assert.NotNull(snapshot);
        Assert.Equal(room.MatchId, snapshot!.MatchId);
        Assert.Contains("u1", snapshot.MembersJson);

        // Restore into a fresh RoomManager sharing the same DB
        var freshManager = new RoomManager(
            factory.Services.GetRequiredService<IServiceScopeFactory>(),
            factory.FakeTime,
            NullLogger<RoomManager>.Instance,
            factory.Services.GetRequiredService<MolkEJamMetrics>());

        var restoredCount = await freshManager.RestoreActiveRoomsAsync();
        Assert.True(restoredCount >= 1);
        var restored = freshManager.GetRoom(room.RoomCode);
        Assert.NotNull(restored);
        Assert.Equal(room.MatchId, restored!.MatchId);
        Assert.Equal(2, restored.Members.Count);
        Assert.All(restored.Members, m => Assert.Null(m.ConnectionId));
    }

    [Fact]
    public async Task SettlementOutbox_RetriesFailedHookAndMarksCompleted()
    {
        var flaky = new FlakySettlementHook();
        await using var baseFactory = new ApiTestFactory();
        await using var factory = baseFactory.WithWebHostBuilder(b =>
        {
            b.ConfigureServices(services =>
            {
                services.AddSingleton<IMatchSettlementHook>(flaky);
            });
        });

        var rooms = factory.Services.GetRequiredService<RoomManager>();
        var settlement = factory.Services.GetRequiredService<IMatchSettlementService>();
        var room = rooms.CreateQuickMatchRoom(
        [
            ("u-outbox-1", "رستم", "rakhsh"),
            ("u-outbox-2", "اسفندیار", "gorz")
        ]);
        room.State!.Phase = "game_over";
        room.State.Cycle = 6;
        room.State.Winner = new WinnerState { PlayerId = "p1", Reason = "badges" };

        await settlement.SettleIfGameOverAsync(room);
        Assert.Equal(1, flaky.Calls);

        // Hook failed; outbox row should be pending
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var row = db.SettlementOutbox.Single(o => o.MatchId == room.MatchId && o.HookName == nameof(FlakySettlementHook));
            Assert.Equal("pending", row.Status);
            Assert.Equal(1, row.Attempts);
        }

        // Now recover hook and advance time past backoff (triggers retry worker and/or manual poll)
        flaky.ShouldFail = false;
        baseFactory.FakeTime.Advance(TimeSpan.FromMinutes(1));

        var worker = new SettlementOutboxWorker(
            factory.Services.GetRequiredService<IServiceScopeFactory>(),
            factory.Services.GetServices<IMatchSettlementHook>(),
            baseFactory.FakeTime,
            factory.Services.GetRequiredService<MolkEJamMetrics>(),
            NullLogger<SettlementOutboxWorker>.Instance);

        await worker.ProcessPendingAsync();
        Assert.True(flaky.Calls >= 2);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var row = db.SettlementOutbox.Single(o => o.MatchId == room.MatchId && o.HookName == nameof(FlakySettlementHook));
            Assert.Equal("completed", row.Status);
        }
    }

    [Fact]
    public async Task DatabaseCleanupWorker_DeletesExpiredRecordsOnly()
    {
        await using var factory = new ApiTestFactory();
        var now = factory.FakeTime.GetUtcNow().UtcDateTime;

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.RefreshTokens.Add(new RefreshTokenEntity { UserId = "u1", TokenHash = "old", CreatedAtUtc = now.AddDays(-20), ExpiresAtUtc = now.AddDays(-10) });
            db.RefreshTokens.Add(new RefreshTokenEntity { UserId = "u1", TokenHash = "fresh", CreatedAtUtc = now, ExpiresAtUtc = now.AddDays(10) });
            db.OtpChallenges.Add(new OtpChallengeEntity { PhoneNumber = "09120000001", CodeHash = "x", CreatedAtUtc = now.AddDays(-3), ExpiresAtUtc = now.AddDays(-2), Consumed = true });
            db.Notifications.Add(new NotificationEntity { UserId = "u1", Title = "old", Body = "b", IsRead = true, CreatedAtUtc = now.AddDays(-40) });
            db.Notifications.Add(new NotificationEntity { UserId = "u1", Title = "unread", Body = "b", IsRead = false, CreatedAtUtc = now.AddDays(-40) });
            await db.SaveChangesAsync();
        }

        var cleanup = new DatabaseCleanupWorker(
            factory.Services.GetRequiredService<IServiceScopeFactory>(),
            factory.FakeTime,
            NullLogger<DatabaseCleanupWorker>.Instance);

        var report = await cleanup.RunCleanupOnceAsync();
        Assert.Equal(1, report.DeletedRefreshTokens);
        Assert.Equal(1, report.DeletedOtpChallenges);
        Assert.Equal(1, report.DeletedNotifications);
    }

    [Fact]
    public async Task HttpSmsOtpProvider_MasksPhone_AndSucceeds()
    {
        Assert.Equal("09***89", HttpSmsOtpProvider.MaskPhoneNumber("09123456789"));

        var handler = new StubHttpMessageHandler((req, _) =>
        {
            Assert.True(req.Headers.Contains("X-API-KEY"));
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK));
        });
        var provider = new HttpSmsOtpProvider(
            new HttpClient(handler),
            new SmsOtpOptions { EndpointUrl = "https://sms.test/send", ApiKey = "test-key", TimeoutSeconds = 5 },
            new MolkEJamMetrics(),
            NullLogger<HttpSmsOtpProvider>.Instance);

        await provider.SendOtpAsync("09123456789", "123456");
    }

    [Fact]
    public async Task CompositePaymentGateway_VerifiesZarinpalAndRejectsInvalidSku()
    {
        var handler = new StubHttpMessageHandler((req, _) =>
        {
            if (req.RequestUri!.AbsoluteUri.Contains("zarinpal.test/verify.json"))
            {
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent(JsonSerializer.Serialize(new { data = new { code = 100, ref_id = 987654 } }))
                });
            }

            if (req.RequestUri.AbsoluteUri.Contains("storekit.test"))
            {
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent(JsonSerializer.Serialize(new { productId = "other_sku" }))
                });
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.BadRequest));
        });

        var gateway = new CompositePaymentGateway(
            new HttpClient(handler),
            new PaymentGatewayOptions
            {
                ZarinpalMerchantId = "m-1",
                ZarinpalBaseUrl = "https://zarinpal.test",
                AppleBearerToken = "apple-tok",
                AppleStoreKitVerifyUrl = "https://storekit.test"
            },
            new MolkEJamMetrics(),
            NullLogger<CompositePaymentGateway>.Instance);

        var ok = await gateway.VerifyReceiptAsync(new PaymentGatewayVerifyRequest(
            "u1", PaymentProviders.Zarinpal, "gems_100", "ext-1", "auth-1", PaymentCurrencies.Irr, 50000));
        Assert.True(ok.Verified);
        Assert.Equal("987654", ok.ExternalReceiptId);

        var mismatch = await gateway.VerifyReceiptAsync(new PaymentGatewayVerifyRequest(
            "u1", PaymentProviders.AppleStoreKit, "gems_100", "ext-2", "tx-2", PaymentCurrencies.Usd, 1.99m));
        Assert.False(mismatch.Verified);
        Assert.Equal("payment_sku_mismatch", mismatch.ErrorCode);
    }
}
