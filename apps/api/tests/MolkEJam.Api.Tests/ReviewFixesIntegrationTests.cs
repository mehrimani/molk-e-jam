using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using MolkEJam.Api.Data;
using MolkEJam.Api.Services;
using MolkEJam.Engine;

namespace MolkEJam.Api.Tests;

public sealed class ReviewFixesIntegrationTests : IAsyncLifetime
{
    private ApiTestFactory _factory = null!;
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public Task InitializeAsync()
    {
        _factory = new ApiTestFactory();
        return Task.CompletedTask;
    }

    public Task DisposeAsync()
    {
        _factory.Dispose();
        return Task.CompletedTask;
    }

    private async Task<(string UserId, string Token)> LoginGuestWithIdAsync(string displayName, string[]? starters = null)
    {
        using var client = _factory.CreateClient();
        var resp = await client.PostAsJsonAsync("/api/auth/guest", new { deviceId = $"dev-{Guid.NewGuid():N}", displayName });
        resp.EnsureSuccessStatusCode();
        var payload = await resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var token = payload.GetProperty("accessToken").GetString()!;
        var userId = payload.GetProperty("userId").GetString()!;

        if (starters is not null)
        {
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
            var starterResp = await client.PostAsJsonAsync("/api/profile/starter-heroes", new { heroIds = starters });
            starterResp.EnsureSuccessStatusCode();
        }

        return (userId, token);
    }

    private HubConnection BuildGameHub(string jwt) => new HubConnectionBuilder()
        .WithUrl(new Uri(_factory.Server.BaseAddress, "/hubs/game"), options =>
        {
            options.Transports = HttpTransportType.LongPolling;
            options.HttpMessageHandlerFactory = _ => _factory.Server.CreateHandler();
            options.AccessTokenProvider = () => Task.FromResult<string?>(jwt);
        })
        .Build();

    private HubConnection BuildPresenceHub(string jwt) => new HubConnectionBuilder()
        .WithUrl(new Uri(_factory.Server.BaseAddress, "/hubs/presence"), options =>
        {
            options.Transports = HttpTransportType.LongPolling;
            options.HttpMessageHandlerFactory = _ => _factory.Server.CreateHandler();
            options.AccessTokenProvider = () => Task.FromResult<string?>(jwt);
        })
        .Build();

    private static async Task<T> WaitForEventAsync<T>(ConcurrentQueue<T> queue, Func<T, bool> predicate, TimeSpan? timeout = null)
    {
        var deadline = DateTime.UtcNow + (timeout ?? TimeSpan.FromSeconds(5));
        while (DateTime.UtcNow < deadline)
        {
            foreach (var item in queue)
            {
                if (predicate(item)) return item;
            }
            await Task.Delay(25);
        }
        throw new TimeoutException($"Expected event of type {typeof(T).Name} was not received in time.");
    }

    [Fact]
    public async Task GameHub_SendIntent_RejectsNonActingPlayer_AndEnforcesCallerPlayerIdOnAuctionAndDuel()
    {
        var (_, tokenA) = await LoginGuestWithIdAsync("رستم");
        var (_, tokenB) = await LoginGuestWithIdAsync("سهراب");

        await using var connA = BuildGameHub(tokenA);
        await using var connB = BuildGameHub(tokenB);

        await connA.StartAsync();
        await connB.StartAsync();

        var created = await connA.InvokeAsync<JsonElement>("CreateRoom", "رستم", "rakhsh", "advanced", true);
        var roomCode = created.GetProperty("roomCode").GetString()!;
        await connB.InvokeAsync<JsonElement>("JoinRoom", roomCode, "سهراب", "gorz");
        await connA.InvokeAsync("StartMatch", roomCode, 0);

        // It is p1's turn (pre_roll). p2 must be rejected with HubException.
        await Assert.ThrowsAsync<HubException>(() =>
            connB.InvokeAsync("SendIntent", roomCode, new { type = "START_ROLL" }));

        // Put room into auction phase and verify forged PlayerId on PLACE_BID is overridden to caller's PlayerId
        var roomManager = _factory.Services.GetRequiredService<RoomManager>();
        var room = roomManager.GetRoom(roomCode)!;
        await room.Gate.WaitAsync();
        try
        {
            room.State!.Phase = "auction";
            room.State.Auction = new AuctionState
            {
                TileId = 1,
                EligibleIds = ["p1", "p2"],
                TurnCursor = 0,
                HighestBid = 0
            };
        }
        finally
        {
            room.Gate.Release();
        }

        // p2 tries to impersonate p1 in PLACE_BID -> must be forced to p2
        await connB.InvokeAsync("SendIntent", roomCode, new { type = "PLACE_BID", playerId = "p1", amount = 20 });
        Assert.Equal("p2", room.State!.Auction!.HighestBidderId);

        // Put room into duel_resolve between p1 and p2; verify p3 (not in duel) or forged playerId is rejected/enforced
        await room.Gate.WaitAsync();
        try
        {
            room.State!.Phase = "duel_resolve";
            room.State.Auction = null;
            room.State.ActiveDuel = new ActiveDuelState
            {
                ChallengerId = "p1",
                OpponentId = "p2",
                TileId = 1,
                StakeType = "gold",
                ChallengerRoll = 1,
                OpponentRoll = 6
            };
            room.State.Players[0].FarrahRerollReady = true;
            room.State.Players[1].FarrahRerollReady = true;
        }
        finally
        {
            room.Gate.Release();
        }

        // p2 sends DUEL_FARRAH_REROLL claiming playerId="p1" -> must reroll p2, NOT p1!
        await connB.InvokeAsync("SendIntent", roomCode, new { type = "DUEL_FARRAH_REROLL", playerId = "p1" });
        Assert.False(room.State!.ActiveDuel!.ChallengerRerolled);
        Assert.True(room.State!.ActiveDuel!.OpponentRerolled);
    }

    [Fact]
    public async Task GameStateBroadcast_RedactsChanceAndChestDecks_AndScopesPeekModalToPeekerOnly()
    {
        var (_, tokenA) = await LoginGuestWithIdAsync("جمشید");
        var (_, tokenB) = await LoginGuestWithIdAsync("رستم");

        await using var connA = BuildGameHub(tokenA);
        await using var connB = BuildGameHub(tokenB);

        var statesA = new ConcurrentQueue<JsonElement>();
        var statesB = new ConcurrentQueue<JsonElement>();
        connA.On<JsonElement>("StateUpdated", s => statesA.Enqueue(s));
        connB.On<JsonElement>("StateUpdated", s => statesB.Enqueue(s));

        await connA.StartAsync();
        await connB.StartAsync();

        var created = await connA.InvokeAsync<JsonElement>("CreateRoom", "جمشید", "jam", "advanced", true);
        var roomCode = created.GetProperty("roomCode").GetString()!;
        await connB.InvokeAsync<JsonElement>("JoinRoom", roomCode, "رستم", "rakhsh");
        await connA.InvokeAsync("StartMatch", roomCode, 0);

        var initialA = await WaitForEventAsync(statesA, _ => true);
        Assert.Equal(0, initialA.GetProperty("chanceDeck").GetArrayLength());
        Assert.Equal(0, initialA.GetProperty("chestDeck").GetArrayLength());

        // Clear queues and trigger PEEK_CARDS as Jamshid (p1)
        while (statesA.TryDequeue(out _)) { }
        while (statesB.TryDequeue(out _)) { }

        await connA.InvokeAsync("SendIntent", roomCode, new { type = "PEEK_CARDS", deckType = "chance" });

        var peekStateA = await WaitForEventAsync(statesA, s =>
            s.TryGetProperty("peekModal", out var pm) && pm.ValueKind == JsonValueKind.Object);
        Assert.Equal(3, peekStateA.GetProperty("peekModal").GetProperty("cards").GetArrayLength());
        Assert.Equal(0, peekStateA.GetProperty("chanceDeck").GetArrayLength());

        var peekStateB = await WaitForEventAsync(statesB, _ => true);
        Assert.True(!peekStateB.TryGetProperty("peekModal", out var pmB) || pmB.ValueKind == JsonValueKind.Null);
        Assert.Equal(0, peekStateB.GetProperty("chanceDeck").GetArrayLength());
    }

    [Fact]
    public async Task RankedMatchSettlement_AdvancesTelemetryQuestsChestsAndSeasonXp_WhilePrivateRoomDoesNot()
    {
        var (u1, token1) = await LoginGuestWithIdAsync("رستم", ["rakhsh", "gorz", "jam", "simurgh"]);
        var (u2, _) = await LoginGuestWithIdAsync("سهراب", ["rakhsh", "gorz", "jam", "simurgh"]);
        var (u3, _) = await LoginGuestWithIdAsync("سیاوش", ["rakhsh", "gorz", "jam", "simurgh"]);
        var (u4, _) = await LoginGuestWithIdAsync("آرش", ["rakhsh", "gorz", "jam", "simurgh"]);

        var roomManager = _factory.Services.GetRequiredService<RoomManager>();
        var settlement = _factory.Services.GetRequiredService<IMatchSettlementService>();

        // 1. Private room (IsPublic=false, IsRanked=false) at Cycle 5 must NOT advance meta progression
        var privateRoom = roomManager.CreateRoom("رستم", "rakhsh", "advanced", isPublic: false, "conn-priv", u1);
        privateRoom.MatchId = Guid.NewGuid();
        privateRoom.Started = true;
        privateRoom.Members.Add(new RoomMember { PlayerId = "p2", UserId = u2, Name = "سهراب", TokenId = "gorz" });
        privateRoom.State = GameEngine.CreateGame(
            [new("p1", "رستم", "rakhsh"), new("p2", "سهراب", "gorz")],
            "advanced");
        privateRoom.State.Cycle = 5;
        privateRoom.State.Phase = "game_over";
        privateRoom.State.Winner = new WinnerState { PlayerId = "p1", Reason = "پایان آزمایشی" };
        await settlement.SettleIfGameOverAsync(privateRoom);

        using var client1 = _factory.CreateClient();
        client1.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token1);

        var seasonBefore = await client1.GetFromJsonAsync<JsonElement>("/api/season/current", JsonOpts);
        Assert.Equal(0, seasonBefore.GetProperty("seasonXp").GetInt32());
        var chestsBefore = await client1.GetFromJsonAsync<JsonElement>("/api/chests", JsonOpts);
        Assert.Equal(0, chestsBefore.GetProperty("victoryChests").GetArrayLength());

        // 2. Ranked room (IsRanked=true, IsPublic=false) at Cycle 5 MUST advance Telemetry, Quests, Chests, and Season XP
        var rankedRoom = roomManager.CreateRankedRoom(
        [
            (u1, "رستم", "rakhsh"),
            (u2, "سهراب", "gorz"),
            (u3, "سیاوش", "jam"),
            (u4, "آرش", "simurgh")
        ]);
        rankedRoom.State!.Cycle = 5;
        rankedRoom.State.Phase = "game_over";
        rankedRoom.State.Winner = new WinnerState { PlayerId = "p1", Reason = "پیروزی لیگ" };
        await settlement.SettleIfGameOverAsync(rankedRoom);

        var seasonAfter = await client1.GetFromJsonAsync<JsonElement>("/api/season/current", JsonOpts);
        Assert.True(seasonAfter.GetProperty("seasonXp").GetInt32() >= SeasonService.WinnerMatchXp);

        var chestsAfter = await client1.GetFromJsonAsync<JsonElement>("/api/chests", JsonOpts);
        Assert.Equal(1, chestsAfter.GetProperty("victoryChests").GetArrayLength());

        var weeklyAfter = await client1.GetFromJsonAsync<JsonElement>("/api/analytics/weekly-farrah", JsonOpts);
        Assert.True(weeklyAfter.GetProperty("totalFarrahXp").GetInt32() > 0);

        var achievementsAfter = await client1.GetFromJsonAsync<JsonElement>("/api/achievements", JsonOpts);
        var matchesWon = achievementsAfter.GetProperty("achievements").EnumerateArray()
            .First(a => a.GetProperty("metric").GetString() == "matches_won");
        Assert.True(matchesWon.GetProperty("progress").GetInt32() >= 1);
    }

    [Fact]
    public async Task VerifyIap_RoyalPass_UnlocksActiveSeasonRoyalPass_AndScopesMarketOwnedToActiveSeason()
    {
        var (_, token) = await LoginGuestWithIdAsync("تهمینه", ["rakhsh", "gorz", "jam", "simurgh"]);
        using var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        // Link account via OTP so IAP is allowed
        var phone = "+989121112233";
        var otpReq = await client.PostAsJsonAsync("/api/auth/otp/request", new { phoneNumber = phone });
        otpReq.EnsureSuccessStatusCode();
        var code = _factory.FakeOtp.GetLastCode(phone)!;
        var otpVer = await client.PostAsJsonAsync("/api/auth/otp/verify", new { phoneNumber = phone, code });
        otpVer.EnsureSuccessStatusCode();
        var linkedPayload = await otpVer.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var linkedToken = linkedPayload.GetProperty("accessToken").GetString()!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", linkedToken);

        // Verify IAP for royal_pass_s1
        var verifyResp = await client.PostAsJsonAsync("/api/market/iap/verify", new
        {
            skuId = "royal_pass_s1",
            provider = "zarinpal",
            currency = "IRR",
            externalReceiptId = $"rcpt-rp-{Guid.NewGuid():N}",
            receiptToken = "valid-token"
        });
        verifyResp.EnsureSuccessStatusCode();

        // Active season must now have royalPassUnlocked == true
        var season = await client.GetFromJsonAsync<JsonElement>("/api/season/current", JsonOpts);
        Assert.True(season.GetProperty("royalPassUnlocked").GetBoolean());

        var market = await client.GetFromJsonAsync<JsonElement>("/api/market", JsonOpts);
        Assert.True(market.GetProperty("royalPass").GetProperty("owned").GetBoolean());

        // Advance time past season end (61 days) so rollover happens -> new season RoyalPass.Owned must be false
        _factory.FakeTime.Advance(TimeSpan.FromDays(61));
        var marketNextSeason = await client.GetFromJsonAsync<JsonElement>("/api/market", JsonOpts);
        Assert.False(marketNextSeason.GetProperty("royalPass").GetProperty("owned").GetBoolean());
    }

    [Fact]
    public async Task HeroOwnership_IsEnforcedAcrossAllFiveEntryPoints_AndEventRoomAttachesCosmetics()
    {
        var (_, token) = await LoginGuestWithIdAsync("کاوه", ["rakhsh", "gorz", "jam", "simurgh"]);
        using var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        // 1. GameHub.CreateRoom rejects unowned hero "taj"
        await using var gameHub = BuildGameHub(token);
        await gameHub.StartAsync();
        await Assert.ThrowsAsync<HubException>(() =>
            gameHub.InvokeAsync<JsonElement>("CreateRoom", "کاوه", "taj", "advanced", true));

        // 2. PresenceHub.JoinRankedQueue rejects unowned hero "taj"
        await using var presenceHub = BuildPresenceHub(token);
        await presenceHub.StartAsync();
        await Assert.ThrowsAsync<HubException>(() =>
            presenceHub.InvokeAsync<JsonElement>("JoinRankedQueue", "taj", (string?)null));

        // 3. CampaignService rejects unowned hero "taj"
        var campResp = await client.PostAsJsonAsync("/api/campaign/1/start", new { tokenId = "taj" });
        Assert.Equal(HttpStatusCode.Forbidden, campResp.StatusCode);

        // 4. LiveEventService rejects unowned hero "taj"
        var evRejectResp = await client.PostAsJsonAsync($"/api/events/{LiveEventService.DefaultEventId}/play", new { tokenId = "taj" });
        Assert.Equal(HttpStatusCode.Forbidden, evRejectResp.StatusCode);

        // 5. LiveEventService with owned hero succeeds, redacts decks, and attaches player cosmetics
        var evOkResp = await client.PostAsJsonAsync($"/api/events/{LiveEventService.DefaultEventId}/play", new { tokenId = "rakhsh" });
        evOkResp.EnsureSuccessStatusCode();
        var evBody = await evOkResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(0, evBody.GetProperty("state").GetProperty("chanceDeck").GetArrayLength());
        var p1Cosmetics = evBody.GetProperty("state").GetProperty("players")[0].GetProperty("cosmetics");
        Assert.False(string.IsNullOrWhiteSpace(p1Cosmetics.GetProperty("diceSkinId").GetString()));
        Assert.False(string.IsNullOrWhiteSpace(p1Cosmetics.GetProperty("frameId").GetString()));
    }

    [Fact]
    public void ProductionSecurityGuard_BlocksDefaultJwtKeyAndDevStubsInProduction()
    {
        var prodEnv = new Microsoft.Extensions.Hosting.Internal.HostingEnvironment { EnvironmentName = "Production" };
        var devEnv = new Microsoft.Extensions.Hosting.Internal.HostingEnvironment { EnvironmentName = "Development" };

        // Default JWT signing key in Production must throw
        Assert.Throws<InvalidOperationException>(() =>
            ProductionSecurityGuard.ValidateOrThrow(
                prodEnv,
                new JwtOptions(),
                otpProvider: null,
                oauthVerifier: null,
                paymentGateway: null));

        // Dev stubs in Production with a strong JWT key must still throw
        var strongJwt = new JwtOptions { SigningKey = "A-Very-Strong-Production-Signing-Key-At-Least-32-Chars-Long!" };
        Assert.Throws<InvalidOperationException>(() =>
            ProductionSecurityGuard.ValidateOrThrow(
                prodEnv,
                strongJwt,
                otpProvider: new DevConsoleOtpProvider(Microsoft.Extensions.Logging.Abstractions.NullLogger<DevConsoleOtpProvider>.Instance),
                oauthVerifier: null,
                paymentGateway: null));

        // Development environment allows defaults
        ProductionSecurityGuard.ValidateOrThrow(
            devEnv,
            new JwtOptions(),
            otpProvider: new DevConsoleOtpProvider(Microsoft.Extensions.Logging.Abstractions.NullLogger<DevConsoleOtpProvider>.Instance),
            oauthVerifier: new DevOAuthTokenVerifier(),
            paymentGateway: new DevPaymentGateway());
    }

    [Fact]
    public async Task OtpEndpoints_AreRateLimitedViaIRateLimitStore()
    {
        using var client = _factory.CreateClient();
        var phone = "+989129998877";

        // 3 OTP requests allowed within 1 minute
        for (var i = 0; i < 3; i++)
        {
            var resp = await client.PostAsJsonAsync("/api/auth/otp/request", new { phoneNumber = phone });
            resp.EnsureSuccessStatusCode();
        }

        // 4th request must return 429 TooManyRequests
        var throttledReq = await client.PostAsJsonAsync("/api/auth/otp/request", new { phoneNumber = phone });
        Assert.Equal(HttpStatusCode.TooManyRequests, throttledReq.StatusCode);

        // 5 OTP verify attempts allowed within 5 minutes, 6th must return 429
        for (var i = 0; i < 5; i++)
        {
            var ver = await client.PostAsJsonAsync("/api/auth/otp/verify", new { phoneNumber = phone, code = "000000" });
            Assert.Equal(HttpStatusCode.BadRequest, ver.StatusCode);
        }

        var throttledVer = await client.PostAsJsonAsync("/api/auth/otp/verify", new { phoneNumber = phone, code = "000000" });
        Assert.Equal(HttpStatusCode.TooManyRequests, throttledVer.StatusCode);
    }

    [Fact]
    public async Task TreasuryCatalog_ContainsEventDamavandCrest_AndPlayerLevelCurveNeverDowngrades()
    {
        var item = TreasuryCatalog.Find("event_damavand_crest");
        Assert.NotNull(item);
        Assert.Equal("legendary", item!.Rarity);

        Assert.Equal(1, PlayerLevelCurve.CalculateLevel(0));
        Assert.Equal(2, PlayerLevelCurve.CalculateLevel(500));
        Assert.Equal(5, PlayerLevelCurve.ApplyMonotonic(currentLevel: 5, farrahXp: 500));
        Assert.Equal(6, PlayerLevelCurve.ApplyMonotonic(currentLevel: 5, farrahXp: 2500));
    }

    [Fact]
    public async Task Leaderboard_ResolvesActiveSeasonDynamically_SupportsFriendsScope_AndHighlightsCurrentPlayer()
    {
        var (u1, token1) = await LoginGuestWithIdAsync("فریدون");
        var (u2, token2) = await LoginGuestWithIdAsync("منوچهر");
        var (u3, _) = await LoginGuestWithIdAsync("افراسیاب");

        // Make u1 and u2 friends, leave u3 as non-friend with higher MMR
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var p1 = db.PlayerProfiles.First(p => p.UserId == u1);
            var p2 = db.PlayerProfiles.First(p => p.UserId == u2);
            var p3 = db.PlayerProfiles.First(p => p.UserId == u3);
            p1.Mmr = 1050;
            p2.Mmr = 1300;
            p3.Mmr = 1800;
            db.Friendships.Add(new FriendshipEntity
            {
                RequesterUserId = u1,
                AddresseeUserId = u2,
                Status = "accepted",
                CreatedAtUtc = _factory.FakeTime.GetUtcNow().UtcDateTime,
                UpdatedAtUtc = _factory.FakeTime.GetUtcNow().UtcDateTime
            });
            await db.SaveChangesAsync();
        }

        using var client1 = _factory.CreateClient();
        client1.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token1);

        // Global scope with limit=1 puts u3 (#1) in entries, and currentUserEntry highlights u1!
        var globalLb = await client1.GetFromJsonAsync<JsonElement>("/api/leaderboard?scope=global&limit=1", JsonOpts);
        Assert.Equal("global", globalLb.GetProperty("scope").GetString());
        Assert.Equal(1, globalLb.GetProperty("entries").GetArrayLength());
        Assert.Equal(u1, globalLb.GetProperty("currentUserEntry").GetProperty("userId").GetString());

        // Friends scope returns only u2 and u1 (not u3)
        var friendsLb = await client1.GetFromJsonAsync<JsonElement>("/api/leaderboard?scope=friends&limit=10", JsonOpts);
        Assert.Equal("friends", friendsLb.GetProperty("scope").GetString());
        var friendUserIds = friendsLb.GetProperty("entries").EnumerateArray()
            .Select(e => e.GetProperty("userId").GetString()!).ToList();
        Assert.Contains(u1, friendUserIds);
        Assert.Contains(u2, friendUserIds);
        Assert.DoesNotContain(u3, friendUserIds);

        // Advance time 61 days for season rollover -> leaderboard seasonId must reflect the new active season!
        var seasonBefore = globalLb.GetProperty("seasonId").GetString()!;
        _factory.FakeTime.Advance(TimeSpan.FromDays(61));
        var lbAfterRollover = await client1.GetFromJsonAsync<JsonElement>("/api/leaderboard?scope=global&limit=5", JsonOpts);
        Assert.NotEqual(seasonBefore, lbAfterRollover.GetProperty("seasonId").GetString());
    }

    [Fact]
    public async Task PresenceHub_QuickMatchQueue_FormsMatchForTwoPlayers_AndLeaveWorks()
    {
        var (_, token1) = await LoginGuestWithIdAsync("زال");
        var (_, token2) = await LoginGuestWithIdAsync("رودابه");

        await using var hub1 = BuildPresenceHub(token1);
        await using var hub2 = BuildPresenceHub(token2);

        var matches1 = new ConcurrentQueue<JsonElement>();
        var matches2 = new ConcurrentQueue<JsonElement>();
        hub1.On<JsonElement>("MatchFound", m => matches1.Enqueue(m));
        hub2.On<JsonElement>("MatchFound", m => matches2.Enqueue(m));

        await hub1.StartAsync();
        await hub2.StartAsync();

        var q1 = await hub1.InvokeAsync<JsonElement>("JoinQuickMatchQueue", "rakhsh");
        Assert.True(q1.GetProperty("inQueue").GetBoolean());

        var left = await hub1.InvokeAsync<JsonElement>("LeaveQuickMatchQueue");
        Assert.False(left.GetProperty("inQueue").GetBoolean());

        await hub1.InvokeAsync<JsonElement>("JoinQuickMatchQueue", "rakhsh");
        await hub2.InvokeAsync<JsonElement>("JoinQuickMatchQueue", "gorz");

        var m1 = await WaitForEventAsync(matches1, _ => true);
        var m2 = await WaitForEventAsync(matches2, _ => true);
        Assert.Equal(m1.GetProperty("roomCode").GetString(), m2.GetProperty("roomCode").GetString());
        Assert.False(m1.GetProperty("isRanked").GetBoolean());
    }

    [Fact]
    public async Task ChestService_EmitsChestReadyNotification_WhenVictoryChestBecomesReady()
    {
        var (userId, token) = await LoginGuestWithIdAsync("بیژن");
        using var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var chestServiceScope = _factory.Services.CreateScope();
        var chestService = chestServiceScope.ServiceProvider.GetRequiredService<IChestService>();
        var granted = await chestService.GrantVictoryChestForMatchAsync(userId, Guid.NewGuid());
        Assert.NotNull(granted);

        var startResp = await client.PostAsync($"/api/chests/{granted!.Id}/start", null);
        startResp.EnsureSuccessStatusCode();

        // Advance time past unlock duration so chest is ready, then fetch overview (triggers chest_ready notification)
        _factory.FakeTime.Advance(TimeSpan.FromHours(25));
        var overviewResp = await client.GetAsync("/api/chests");
        overviewResp.EnsureSuccessStatusCode();

        var notifications = await client.GetFromJsonAsync<JsonElement>("/api/notifications", JsonOpts);
        var hasChestReady = notifications.GetProperty("notifications").EnumerateArray()
            .Any(n => n.GetProperty("type").GetString() == "chest_ready");
        Assert.True(hasChestReady);
    }
}
