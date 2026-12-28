using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;

namespace MolkEJam.Api.Tests;

public sealed class AuthAndStartersIntegrationTests : IClassFixture<ApiTestFactory>
{
    private readonly ApiTestFactory _factory;
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public AuthAndStartersIntegrationTests(ApiTestFactory factory)
    {
        _factory = factory;
    }

    [Fact]
    public async Task GuestLogin_IssuesJwtAndRotatingRefreshToken_AndPreservesUserAcrossReLogin()
    {
        using var client = _factory.CreateClient();
        var deviceId = $"dev-{Guid.NewGuid():N}";

        // 1. Instant guest login
        var loginResp = await client.PostAsJsonAsync("/api/auth/guest", new { deviceId, displayName = "رستمِ تست" });
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);

        var loginPayload = await loginResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var userId = loginPayload.GetProperty("userId").GetString();
        var accessToken = loginPayload.GetProperty("accessToken").GetString();
        var refreshToken = loginPayload.GetProperty("refreshToken").GetString();

        Assert.False(string.IsNullOrWhiteSpace(userId));
        Assert.False(string.IsNullOrWhiteSpace(accessToken));
        Assert.False(string.IsNullOrWhiteSpace(refreshToken));
        Assert.True(loginPayload.GetProperty("isGuest").GetBoolean());

        // 2. Access protected /api/profile/me with JWT
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        var meResp = await client.GetAsync("/api/profile/me");
        Assert.Equal(HttpStatusCode.OK, meResp.StatusCode);
        var me = await meResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(userId, me.GetProperty("userId").GetString());
        Assert.Equal("رستمِ تست", me.GetProperty("displayName").GetString());
        Assert.False(me.GetProperty("startersLocked").GetBoolean());

        // 3. Rotate refresh token
        var refreshResp = await client.PostAsJsonAsync("/api/auth/refresh", new { refreshToken });
        Assert.Equal(HttpStatusCode.OK, refreshResp.StatusCode);
        var rotated = await refreshResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var newAccessToken = rotated.GetProperty("accessToken").GetString();
        var newRefreshToken = rotated.GetProperty("refreshToken").GetString();
        Assert.False(string.IsNullOrWhiteSpace(newAccessToken));
        Assert.NotEqual(refreshToken, newRefreshToken);

        // 4. Reusing old refresh token must fail (401)
        var replayResp = await client.PostAsJsonAsync("/api/auth/refresh", new { refreshToken });
        Assert.Equal(HttpStatusCode.Unauthorized, replayResp.StatusCode);

        // 5. Same deviceId returns same userId
        var reloginResp = await client.PostAsJsonAsync("/api/auth/guest", new { deviceId });
        Assert.Equal(HttpStatusCode.OK, reloginResp.StatusCode);
        var relogin = await reloginResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(userId, relogin.GetProperty("userId").GetString());
    }

    [Fact]
    public async Task StarterHeroes_PreviewAll10_Select4Permanently_AndRejectChangesOrInvalidSets()
    {
        using var client = _factory.CreateClient();

        // 1. Preview all 10 heroes
        var heroesResp = await client.GetAsync("/api/heroes");
        Assert.Equal(HttpStatusCode.OK, heroesResp.StatusCode);
        var heroes = await heroesResp.Content.ReadFromJsonAsync<List<JsonElement>>(JsonOpts);
        Assert.NotNull(heroes);
        Assert.Equal(10, heroes!.Count);
        Assert.Contains(heroes, h => h.GetProperty("id").GetString() == "rakhsh" && !string.IsNullOrWhiteSpace(h.GetProperty("powerName").GetString()));
        Assert.Contains(heroes, h => h.GetProperty("id").GetString() == "siavash" && !string.IsNullOrWhiteSpace(h.GetProperty("heroName").GetString()));

        // 2. Guest login
        var loginResp = await client.PostAsJsonAsync("/api/auth/guest", new { deviceId = $"dev-{Guid.NewGuid():N}" });
        var login = await loginResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.GetProperty("accessToken").GetString());

        // 3. Invalid selections rejected (wrong count, duplicates, unknown)
        var tooFew = await client.PostAsJsonAsync("/api/profile/starter-heroes", new { heroIds = new[] { "rakhsh", "simurgh", "gorz" } });
        Assert.Equal(HttpStatusCode.BadRequest, tooFew.StatusCode);

        var dupes = await client.PostAsJsonAsync("/api/profile/starter-heroes", new { heroIds = new[] { "rakhsh", "rakhsh", "gorz", "kaveh" } });
        Assert.Equal(HttpStatusCode.BadRequest, dupes.StatusCode);

        var unknown = await client.PostAsJsonAsync("/api/profile/starter-heroes", new { heroIds = new[] { "rakhsh", "simurgh", "gorz", "not-a-hero" } });
        Assert.Equal(HttpStatusCode.BadRequest, unknown.StatusCode);

        // 4. Valid 4 starter heroes locked permanently
        var chosen = new[] { "rakhsh", "simurgh", "jam", "derafsh" };
        var selectResp = await client.PostAsJsonAsync("/api/profile/starter-heroes", new { heroIds = chosen });
        Assert.Equal(HttpStatusCode.OK, selectResp.StatusCode);
        var profile = await selectResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.True(profile.GetProperty("startersLocked").GetBoolean());
        var starterIds = profile.GetProperty("starterHeroIds").EnumerateArray().Select(e => e.GetString()).ToArray();
        Assert.Equal(chosen, starterIds);
        var unlockedIds = profile.GetProperty("unlockedHeroIds").EnumerateArray().Select(e => e.GetString()).ToArray();
        Assert.Equal(chosen, unlockedIds);

        // 5. Re-selecting after lock must fail with 409 Conflict
        var secondAttempt = await client.PostAsJsonAsync("/api/profile/starter-heroes", new { heroIds = new[] { "gorz", "kaveh", "arash", "taj" } });
        Assert.Equal(HttpStatusCode.Conflict, secondAttempt.StatusCode);
    }

    [Fact]
    public async Task GuestUpgrade_WithMobileOtp_PreservesUserIdAndStarterProfile_AndBlocksDuplicatePhone()
    {
        using var client = _factory.CreateClient();
        var phone = $"+98912{Random.Shared.Next(1000000, 9999999)}";

        // 1. Guest login + pick 4 starters
        var loginResp = await client.PostAsJsonAsync("/api/auth/guest", new { deviceId = $"dev-{Guid.NewGuid():N}", displayName = "کاوهِ مهمان" });
        var login = await loginResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var originalUserId = login.GetProperty("userId").GetString()!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.GetProperty("accessToken").GetString());

        var chosen = new[] { "kaveh", "gorz", "arash", "taj" };
        var starterResp = await client.PostAsJsonAsync("/api/profile/starter-heroes", new { heroIds = chosen });
        Assert.Equal(HttpStatusCode.OK, starterResp.StatusCode);

        // 2. Request OTP
        var reqResp = await client.PostAsJsonAsync("/api/auth/otp/request", new { phoneNumber = phone });
        Assert.Equal(HttpStatusCode.OK, reqResp.StatusCode);
        var code = _factory.FakeOtp.GetLastCode(phone);
        Assert.False(string.IsNullOrWhiteSpace(code));

        // 3. Wrong OTP fails
        var badVerify = await client.PostAsJsonAsync("/api/auth/otp/verify", new { phoneNumber = phone, code = "000000" });
        Assert.Equal(HttpStatusCode.BadRequest, badVerify.StatusCode);

        // 4. Correct OTP upgrades guest in-place
        var verifyResp = await client.PostAsJsonAsync("/api/auth/otp/verify", new { phoneNumber = phone, code });
        Assert.Equal(HttpStatusCode.OK, verifyResp.StatusCode);
        var upgraded = await verifyResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(originalUserId, upgraded.GetProperty("userId").GetString());
        Assert.Equal("otp", upgraded.GetProperty("authType").GetString());
        Assert.False(upgraded.GetProperty("isGuest").GetBoolean());

        // 5. Profile retains locked starters and phone number
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", upgraded.GetProperty("accessToken").GetString());
        var meResp = await client.GetAsync("/api/profile/me");
        Assert.Equal(HttpStatusCode.OK, meResp.StatusCode);
        var me = await meResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(originalUserId, me.GetProperty("userId").GetString());
        Assert.Equal(phone, me.GetProperty("phoneNumber").GetString());
        Assert.True(me.GetProperty("startersLocked").GetBoolean());
        Assert.Equal(chosen, me.GetProperty("starterHeroIds").EnumerateArray().Select(e => e.GetString()).ToArray());

        // 6. Another guest cannot link the same phone number (409 Conflict)
        using var otherClient = _factory.CreateClient();
        var otherLogin = await (await otherClient.PostAsJsonAsync("/api/auth/guest", new { deviceId = $"dev-{Guid.NewGuid():N}" })).Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        otherClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", otherLogin.GetProperty("accessToken").GetString());
        await otherClient.PostAsJsonAsync("/api/auth/otp/request", new { phoneNumber = phone });
        var secondCode = _factory.FakeOtp.GetLastCode(phone);
        var conflictResp = await otherClient.PostAsJsonAsync("/api/auth/otp/verify", new { phoneNumber = phone, code = secondCode });
        Assert.Equal(HttpStatusCode.Conflict, conflictResp.StatusCode);
    }

    [Fact]
    public async Task GuestUpgrade_WithGoogleOrAppleOAuth_PreservesUserIdAndProfile()
    {
        using var client = _factory.CreateClient();

        // 1. Guest login + pick 4 starters
        var loginResp = await client.PostAsJsonAsync("/api/auth/guest", new { deviceId = $"dev-{Guid.NewGuid():N}", displayName = "تهمینه" });
        var login = await loginResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var originalUserId = login.GetProperty("userId").GetString()!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.GetProperty("accessToken").GetString());

        var chosen = new[] { "bazuband", "rakhsh", "simurgh", "siavash" };
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/profile/starter-heroes", new { heroIds = chosen })).StatusCode);

        // 2. Link Google OAuth
        var googleToken = $"google-id-token-{Guid.NewGuid():N}";
        var linkResp = await client.PostAsJsonAsync("/api/auth/link/oauth", new { provider = "google", idToken = googleToken });
        Assert.Equal(HttpStatusCode.OK, linkResp.StatusCode);
        var linked = await linkResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(originalUserId, linked.GetProperty("userId").GetString());
        Assert.Equal("google", linked.GetProperty("authType").GetString());
        Assert.False(linked.GetProperty("isGuest").GetBoolean());

        // 3. Profile retains starters and oauthProvider
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", linked.GetProperty("accessToken").GetString());
        var me = await (await client.GetAsync("/api/profile/me")).Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("google", me.GetProperty("oauthProvider").GetString());
        Assert.Equal(chosen, me.GetProperty("starterHeroIds").EnumerateArray().Select(e => e.GetString()).ToArray());

        // 4. Duplicate OAuth token on another guest fails with 409 Conflict
        using var otherClient = _factory.CreateClient();
        var otherLogin = await (await otherClient.PostAsJsonAsync("/api/auth/guest", new { deviceId = $"dev-{Guid.NewGuid():N}" })).Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        otherClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", otherLogin.GetProperty("accessToken").GetString());
        var conflictResp = await otherClient.PostAsJsonAsync("/api/auth/link/oauth", new { provider = "google", idToken = googleToken });
        Assert.Equal(HttpStatusCode.Conflict, conflictResp.StatusCode);
    }

    [Fact]
    public async Task GameHub_RejectsUnauthenticatedConnection()
    {
        var hubUrl = new Uri(_factory.Server.BaseAddress, "/hubs/game");
        await using var conn = new HubConnectionBuilder()
            .WithUrl(hubUrl, options =>
            {
                options.Transports = HttpTransportType.LongPolling;
                options.HttpMessageHandlerFactory = _ => _factory.Server.CreateHandler();
            })
            .Build();

        var ex = await Assert.ThrowsAsync<HttpRequestException>(() => conn.StartAsync());
        Assert.Equal(HttpStatusCode.Unauthorized, ex.StatusCode);
    }

    [Fact]
    public async Task GameHub_ReconnectsStrictlyByAuthenticatedUserId_BlocksSameNameHijack()
    {
        using var client = _factory.CreateClient();

        // Login Player A and Player B with distinct guest accounts
        var loginA = await (await client.PostAsJsonAsync("/api/auth/guest", new { deviceId = $"dev-a-{Guid.NewGuid():N}", displayName = "رستمِ دستان" }))
            .Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var tokenA = loginA.GetProperty("accessToken").GetString()!;

        var loginB = await (await client.PostAsJsonAsync("/api/auth/guest", new { deviceId = $"dev-b-{Guid.NewGuid():N}", displayName = "رستمِ دستان" }))
            .Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var tokenB = loginB.GetProperty("accessToken").GetString()!;

        HubConnection BuildHub(string jwt) => new HubConnectionBuilder()
            .WithUrl(new Uri(_factory.Server.BaseAddress, "/hubs/game"), options =>
            {
                options.Transports = HttpTransportType.LongPolling;
                options.HttpMessageHandlerFactory = _ => _factory.Server.CreateHandler();
                options.AccessTokenProvider = () => Task.FromResult<string?>(jwt);
            })
            .Build();

        // Player A creates room & starts match with bots
        string roomCode;
        await using (var connA = BuildHub(tokenA))
        {
            await connA.StartAsync();
            var created = await connA.InvokeAsync<JsonElement>("CreateRoom", "رستمِ دستان", "rakhsh", "advanced", true);
            roomCode = created.GetProperty("roomCode").GetString()!;
            Assert.Equal("p1", created.GetProperty("playerId").GetString());
            await connA.InvokeAsync("StartMatch", roomCode, 2);
            await connA.StopAsync();
        }

        // Player B tries to hijack Player A's seat using the exact same display name -> MUST FAIL
        await using (var connB = BuildHub(tokenB))
        {
            await connB.StartAsync();
            await Assert.ThrowsAsync<HubException>(() =>
                connB.InvokeAsync<JsonElement>("JoinRoom", roomCode, "رستمِ دستان", "rakhsh"));
        }

        // Player A reconnects with their own JWT -> MUST SUCCEED with reconnected = true and playerId = p1
        await using (var connAReconnect = BuildHub(tokenA))
        {
            await connAReconnect.StartAsync();
            var rejoined = await connAReconnect.InvokeAsync<JsonElement>("JoinRoom", roomCode, "نامِ دیگر", "rakhsh");
            Assert.True(rejoined.GetProperty("reconnected").GetBoolean());
            Assert.Equal("p1", rejoined.GetProperty("playerId").GetString());
        }
    }
}
