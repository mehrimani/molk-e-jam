using System.Collections.Concurrent;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR.Client;

namespace MolkEJam.Api.Tests;

public sealed class TelemetryAndWeeklyChartIntegrationTests : IAsyncLifetime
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

    private async Task<(string UserId, string AccessToken)> LoginGuestAsync(string displayName)
    {
        using var client = _factory.CreateClient();
        var resp = await client.PostAsJsonAsync("/api/auth/guest", new { deviceId = $"dev-{Guid.NewGuid():N}", displayName });
        resp.EnsureSuccessStatusCode();
        var payload = await resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        return (
            payload.GetProperty("userId").GetString()!,
            payload.GetProperty("accessToken").GetString()!
        );
    }

    private HttpClient CreateAuthedClient(string jwt)
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", jwt);
        return client;
    }

    private HubConnection BuildHub(string jwt) => new HubConnectionBuilder()
        .WithUrl(new Uri(_factory.Server.BaseAddress, "/hubs/game"), options =>
        {
            options.Transports = HttpTransportType.LongPolling;
            options.HttpMessageHandlerFactory = _ => _factory.Server.CreateHandler();
            options.AccessTokenProvider = () => Task.FromResult<string?>(jwt);
        })
        .Build();

    private static async Task<T> WaitForEventAsync<T>(ConcurrentQueue<T> queue, Func<T, bool> predicate, TimeSpan? timeout = null)
    {
        var deadline = DateTime.UtcNow + (timeout ?? TimeSpan.FromSeconds(8));
        while (DateTime.UtcNow < deadline)
        {
            foreach (var item in queue)
            {
                if (predicate(item)) return item;
            }
            await Task.Delay(20);
        }
        throw new TimeoutException($"Expected event of type {typeof(T).Name} was not received in time.");
    }

    private static async Task<JsonElement> DriveMatchToCycleAndSettleAsync(
        IReadOnlyList<HubConnection> conns,
        string roomCode,
        int targetCycle,
        ConcurrentQueue<JsonElement> summaryEvents)
    {
        var connA = conns[0];
        JsonElement? latestState = null;
        var stateVersion = 0;
        using var stateSub = connA.On<JsonElement>("StateUpdated", s =>
        {
            latestState = s;
            Interlocked.Increment(ref stateVersion);
        });

        await connA.InvokeAsync("StartMatch", roomCode, 0);

        async Task<bool> WaitForNextStateAsync(int previousVersion)
        {
            var deadline = DateTime.UtcNow + TimeSpan.FromSeconds(1);
            while (Volatile.Read(ref stateVersion) == previousVersion && DateTime.UtcNow < deadline)
                await Task.Delay(5);
            return Volatile.Read(ref stateVersion) != previousVersion;
        }

        await WaitForNextStateAsync(0);

        HubConnection ConnForPlayerId(string playerId)
        {
            var idx = int.Parse(playerId[1..]) - 1;
            return conns[idx];
        }

        async Task StepPhaseAsync(JsonElement state)
        {
            var phase = state.GetProperty("phase").GetString()!;
            var curIdx = state.GetProperty("currentPlayerIndex").GetInt32();
            var actingConn = conns[curIdx];

            switch (phase)
            {
                case "pre_roll":
                    await actingConn.InvokeAsync("SendIntent", roomCode, new { type = "START_ROLL" });
                    break;
                case "dice_decision":
                    await actingConn.InvokeAsync("SendIntent", roomCode, new { type = "CONFIRM_DICE_MOVE" });
                    break;
                case "landed_unowned":
                    if (state.GetProperty("players")[curIdx].GetProperty("money").GetInt32() >= 500)
                        await actingConn.InvokeAsync("SendIntent", roomCode, new { type = "BUY_PROPERTY" });
                    else
                        await actingConn.InvokeAsync("SendIntent", roomCode, new { type = "DECLINE_TO_AUCTION" });
                    break;
                case "rent_decision":
                    await actingConn.InvokeAsync("SendIntent", roomCode, new { type = "RESOLVE_RENT", choice = "pay" });
                    break;
                case "card_drawn":
                    await actingConn.InvokeAsync("SendIntent", roomCode, new { type = "RESOLVE_CARD" });
                    break;
                case "duel_offer":
                    await actingConn.InvokeAsync("SendIntent", roomCode, new { type = "OFFER_DUEL_DECISION", accept = false });
                    break;
                case "duel_resolve":
                    await actingConn.InvokeAsync("SendIntent", roomCode, new { type = "FINALIZE_DUEL" });
                    break;
                case "auction":
                    var auc = state.GetProperty("auction");
                    var bidderId = auc.GetProperty("eligibleIds")[auc.GetProperty("turnCursor").GetInt32()].GetString()!;
                    await ConnForPlayerId(bidderId).InvokeAsync("SendIntent", roomCode, new { type = "PASS_BID", playerId = bidderId });
                    break;
                case "debt":
                    var debtorId = state.TryGetProperty("pendingDebt", out var debtObj) && debtObj.ValueKind == JsonValueKind.Object
                        ? debtObj.GetProperty("debtorId").GetString()!
                        : state.GetProperty("players")[curIdx].GetProperty("id").GetString()!;
                    await ConnForPlayerId(debtorId).InvokeAsync("SendIntent", roomCode, new { type = "DECLARE_BANKRUPTCY" });
                    break;
                case "post_action":
                    await actingConn.InvokeAsync("SendIntent", roomCode, new { type = "END_TURN" });
                    break;
                default:
                    throw new InvalidOperationException($"Unhandled phase '{phase}' in test match driver.");
            }
        }

        var safety = 0;
        while (latestState.HasValue &&
               latestState.Value.GetProperty("phase").GetString() != "game_over" &&
               latestState.Value.GetProperty("cycle").GetInt32() < targetCycle &&
               safety++ < 1200)
        {
            var ver = Volatile.Read(ref stateVersion);
            await StepPhaseAsync(latestState.Value);
            if (!await WaitForNextStateAsync(ver))
            {
                var stuckPhase = latestState.Value.GetProperty("phase").GetString();
                var stuckCycle = latestState.Value.GetProperty("cycle").GetInt32();
                throw new InvalidOperationException($"Match driver stuck at phase={stuckPhase}, cycle={stuckCycle}.");
            }
        }

        // Now bankrupt active players one by one until game_over
        var settleSafety = 0;
        while (latestState.HasValue &&
               latestState.Value.GetProperty("phase").GetString() != "game_over" &&
               settleSafety++ < 800)
        {
            var state = latestState.Value;
            var phase = state.GetProperty("phase").GetString()!;
            if (phase is "pre_roll" or "post_action")
            {
                var curIdx = state.GetProperty("currentPlayerIndex").GetInt32();
                var curPlayer = state.GetProperty("players")[curIdx];
                var curId = curPlayer.GetProperty("id").GetString()!;
                var partnerId = state.GetProperty("players").EnumerateArray()
                    .Select(p => (Id: p.GetProperty("id").GetString()!, Bankrupt: p.GetProperty("bankrupt").GetBoolean()))
                    .First(p => !p.Bankrupt && p.Id != curId).Id;

                var actingConn = conns[curIdx];
                var ver1 = Volatile.Read(ref stateVersion);
                await actingConn.InvokeAsync("SendIntent", roomCode, new { type = "FORM_PACT", partnerId });
                var formed = await WaitForNextStateAsync(ver1);

                if (latestState.Value.GetProperty("phase").GetString() == "game_over") break;

                if (formed)
                {
                    var ver2 = Volatile.Read(ref stateVersion);
                    await actingConn.InvokeAsync("SendIntent", roomCode, new { type = "BREAK_PACT", partnerId });
                    await WaitForNextStateAsync(ver2);
                }
                else
                {
                    // Already had a pact with partnerId -> break it directly
                    var ver2 = Volatile.Read(ref stateVersion);
                    await actingConn.InvokeAsync("SendIntent", roomCode, new { type = "BREAK_PACT", partnerId });
                    if (!await WaitForNextStateAsync(ver2))
                    {
                        var ver3 = Volatile.Read(ref stateVersion);
                        await StepPhaseAsync(latestState.Value);
                        await WaitForNextStateAsync(ver3);
                    }
                }
            }
            else
            {
                var ver = Volatile.Read(ref stateVersion);
                await StepPhaseAsync(state);
                await WaitForNextStateAsync(ver);
            }
        }

        return await WaitForEventAsync(summaryEvents, e => e.GetProperty("roomCode").GetString() == roomCode);
    }

    private static Task<JsonElement> DriveTwoPlayerMatchToCycleAndSettleAsync(
        HubConnection connA,
        HubConnection connB,
        string roomCode,
        int targetCycle,
        ConcurrentQueue<JsonElement> summaryEvents) =>
        DriveMatchToCycleAndSettleAsync([connA, connB], roomCode, targetCycle, summaryEvents);

    [Fact]
    public async Task HeroStats_ComputesBaseIdentity50To100_PlusLiveTelemetryBonus0To50_AfterValidMatch()
    {
        var (_, tokenA) = await LoginGuestAsync("رستم");
        var (_, tokenB) = await LoginGuestAsync("سهراب");

        using var clientA = CreateAuthedClient(tokenA);
        using var clientB = CreateAuthedClient(tokenB);

        // Lock 4 starter heroes for both players
        var startersA = await clientA.PostAsJsonAsync("/api/profile/starter-heroes", new { heroIds = new[] { "rakhsh", "gorz", "jam", "arash" } });
        startersA.EnsureSuccessStatusCode();
        var startersB = await clientB.PostAsJsonAsync("/api/profile/starter-heroes", new { heroIds = new[] { "rakhsh", "gorz", "simurgh", "kaveh" } });
        startersB.EnsureSuccessStatusCode();

        // Baseline GET /api/heroes/stats before any matches
        var beforeResp = await clientA.GetAsync("/api/heroes/stats");
        beforeResp.EnsureSuccessStatusCode();
        var before = await beforeResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);

        Assert.Equal(20, before.GetProperty("windowSize").GetInt32());
        var heroesBefore = before.GetProperty("heroes").EnumerateArray().ToList();
        Assert.Equal(10, heroesBefore.Count);

        foreach (var hero in heroesBefore)
        {
            var baseStats = hero.GetProperty("baseStats");
            var bonus = hero.GetProperty("telemetryBonus");
            var total = hero.GetProperty("totalStats");

            foreach (var statKey in new[] { "zoorBazoo", "takht", "kherad", "paydari", "farrah" })
            {
                var b = baseStats.GetProperty(statKey).GetInt32();
                var t = bonus.GetProperty(statKey).GetInt32();
                var tot = total.GetProperty(statKey).GetInt32();
                Assert.InRange(b, 50, 100);
                Assert.Equal(0, t);
                Assert.Equal(b, tot);
            }
        }

        // Play and settle a valid public match reaching Cycle >= 4
        await using var connA = BuildHub(tokenA);
        await using var connB = BuildHub(tokenB);
        var summaryEvents = new ConcurrentQueue<JsonElement>();
        connA.On<JsonElement>("MatchSummaryReady", evt => summaryEvents.Enqueue(evt));
        await connA.StartAsync();
        await connB.StartAsync();

        var created = await connA.InvokeAsync<JsonElement>("CreateRoom", "رستم", "rakhsh", "advanced", true);
        var roomCode = created.GetProperty("roomCode").GetString()!;
        await connB.InvokeAsync<JsonElement>("JoinRoom", roomCode, "سهراب", "gorz");

        var summary = await DriveTwoPlayerMatchToCycleAndSettleAsync(connA, connB, roomCode, targetCycle: 4, summaryEvents);
        Assert.True(summary.GetProperty("cyclesPlayed").GetInt32() >= 4);

        // Verify live telemetry bonus updated for player A's rakhsh (and within 0..50)
        var afterResp = await clientA.GetAsync("/api/heroes/stats");
        afterResp.EnsureSuccessStatusCode();
        var after = await afterResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var rakhshAfter = after.GetProperty("heroes").EnumerateArray().First(h => h.GetProperty("heroId").GetString() == "rakhsh");

        Assert.True(rakhshAfter.GetProperty("isOwned").GetBoolean());
        Assert.Equal(1, rakhshAfter.GetProperty("matchesPlayed").GetInt32());
        Assert.Equal(1, rakhshAfter.GetProperty("recentSampleCount").GetInt32());

        var bonusSum = 0;
        foreach (var statKey in new[] { "zoorBazoo", "takht", "kherad", "paydari", "farrah" })
        {
            var b = rakhshAfter.GetProperty("baseStats").GetProperty(statKey).GetInt32();
            var t = rakhshAfter.GetProperty("telemetryBonus").GetProperty(statKey).GetInt32();
            var tot = rakhshAfter.GetProperty("totalStats").GetProperty(statKey).GetInt32();
            Assert.InRange(t, 0, 50);
            Assert.Equal(b + t, tot);
            bonusSum += t;
        }
        Assert.True(bonusSum > 0, "Expected non-zero live telemetry bonus after completing a valid Cycle >= 4 match.");
    }

    [Fact]
    public async Task SixPlayerRoom_WhenAllOwnedHeroesTaken_AssignsGuestHeroWithNotice_AndDoesNotRecordHeroStats()
    {
        var sharedStarters = new[] { "rakhsh", "gorz", "jam", "arash" };
        var players = new List<(string UserId, string Token, string Name)>();
        for (var i = 1; i <= 6; i++)
        {
            var (uid, tok) = await LoginGuestAsync($"پهلوان {i}");
            using var client = CreateAuthedClient(tok);
            var lockResp = await client.PostAsJsonAsync("/api/profile/starter-heroes", new { heroIds = sharedStarters });
            lockResp.EnsureSuccessStatusCode();
            players.Add((uid, tok, $"پهلوان {i}"));
        }

        var conns = players.Select(p => BuildHub(p.Token)).ToList();
        try
        {
            var summaryEvents = new ConcurrentQueue<JsonElement>();
            var guestNotices = new ConcurrentQueue<JsonElement>();
            conns[0].On<JsonElement>("MatchSummaryReady", evt => summaryEvents.Enqueue(evt));
            conns[4].On<JsonElement>("GuestHeroNotice", evt => guestNotices.Enqueue(evt));

            foreach (var c in conns)
                await c.StartAsync();

            // Players 1..4 occupy all 4 of player 5's starter heroes
            var created = await conns[0].InvokeAsync<JsonElement>("CreateRoom", players[0].Name, "rakhsh", "advanced", true);
            var roomCode = created.GetProperty("roomCode").GetString()!;

            await conns[1].InvokeAsync<JsonElement>("JoinRoom", roomCode, players[1].Name, "gorz");
            await conns[2].InvokeAsync<JsonElement>("JoinRoom", roomCode, players[2].Name, "jam");
            await conns[3].InvokeAsync<JsonElement>("JoinRoom", roomCode, players[3].Name, "arash");

            // Player 5 has all 4 owned heroes taken -> chooses free unowned hero "simurgh" as guest hero
            var join5 = await conns[4].InvokeAsync<JsonElement>("JoinRoom", roomCode, players[4].Name, "simurgh");
            Assert.True(join5.GetProperty("isGuestHero").GetBoolean());
            Assert.Equal("simurgh", join5.GetProperty("tokenId").GetString());
            var notice = join5.GetProperty("guestHeroNotice").GetString();
            Assert.False(string.IsNullOrWhiteSpace(notice));
            Assert.Contains("مهمان", notice);
            Assert.Contains("خریداری", notice);
            Assert.Contains("آمار", notice);

            var noticeEvt = await WaitForEventAsync(guestNotices, e => e.GetProperty("tokenId").GetString() == "simurgh");
            Assert.Equal(notice, noticeEvt.GetProperty("message").GetString());

            // Player 6 also joins as guest hero (completing the 6-player room)
            var join6 = await conns[5].InvokeAsync<JsonElement>("JoinRoom", roomCode, players[5].Name, "kaveh");
            Assert.True(join6.GetProperty("isGuestHero").GetBoolean());
            Assert.Equal("kaveh", join6.GetProperty("tokenId").GetString());

            // Drive the 6-player public match to Cycle >= 4 and settle
            var summary = await DriveMatchToCycleAndSettleAsync(conns, roomCode, targetCycle: 4, summaryEvents);
            Assert.True(summary.GetProperty("cyclesPlayed").GetInt32() >= 4);

            // Player 5's guest hero "simurgh" must NOT have stats recorded or displayed until purchased
            using var client5 = CreateAuthedClient(players[4].Token);
            var stats5Resp = await client5.GetAsync("/api/heroes/stats");
            stats5Resp.EnsureSuccessStatusCode();
            var stats5 = await stats5Resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
            var simurghStats = stats5.GetProperty("heroes").EnumerateArray()
                .First(h => h.GetProperty("heroId").GetString() == "simurgh");

            Assert.False(simurghStats.GetProperty("isOwned").GetBoolean());
            Assert.True(simurghStats.GetProperty("statsHiddenUntilPurchased").GetBoolean());
            Assert.Equal(0, simurghStats.GetProperty("matchesPlayed").GetInt32());
            Assert.Equal(0, simurghStats.GetProperty("recentSampleCount").GetInt32());
            Assert.Equal(0, simurghStats.GetProperty("telemetryBonus").GetProperty("zoorBazoo").GetInt32());
            Assert.Equal(0, simurghStats.GetProperty("telemetryBonus").GetProperty("farrah").GetInt32());

            // Meanwhile Player 1's owned hero "rakhsh" DID record stats
            using var client1 = CreateAuthedClient(players[0].Token);
            var stats1Resp = await client1.GetAsync("/api/heroes/stats");
            stats1Resp.EnsureSuccessStatusCode();
            var stats1 = await stats1Resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
            var rakhshStats = stats1.GetProperty("heroes").EnumerateArray()
                .First(h => h.GetProperty("heroId").GetString() == "rakhsh");
            Assert.Equal(1, rakhshStats.GetProperty("matchesPlayed").GetInt32());
        }
        finally
        {
            foreach (var c in conns)
                await c.DisposeAsync();
        }
    }

    [Fact]
    public async Task AntiFarming_PrivateRoom_And_UnderCycle4_DoNotRecordHeroStatsOrDailyMetrics()
    {
        var (_, tokenA) = await LoginGuestAsync("فریدون");
        var (_, tokenB) = await LoginGuestAsync("زال");

        using var clientA = CreateAuthedClient(tokenA);
        using var clientB = CreateAuthedClient(tokenB);

        await (await clientA.PostAsJsonAsync("/api/profile/starter-heroes", new { heroIds = new[] { "rakhsh", "gorz", "jam", "arash" } })).Content.ReadAsStringAsync();
        await (await clientB.PostAsJsonAsync("/api/profile/starter-heroes", new { heroIds = new[] { "rakhsh", "gorz", "simurgh", "kaveh" } })).Content.ReadAsStringAsync();

        await using var connA = BuildHub(tokenA);
        await using var connB = BuildHub(tokenB);
        var summaryEvents = new ConcurrentQueue<JsonElement>();
        connA.On<JsonElement>("MatchSummaryReady", evt => summaryEvents.Enqueue(evt));
        await connA.StartAsync();
        await connB.StartAsync();

        // 1. Private room reaching Cycle >= 4 must NOT record metrics or hero stats
        var privRoom = await connA.InvokeAsync<JsonElement>("CreateRoom", "فریدون", "rakhsh", "advanced", false);
        var privCode = privRoom.GetProperty("roomCode").GetString()!;
        await connB.InvokeAsync<JsonElement>("JoinRoom", privCode, "زال", "gorz");
        var privSummary = await DriveTwoPlayerMatchToCycleAndSettleAsync(connA, connB, privCode, targetCycle: 4, summaryEvents);
        Assert.True(privSummary.GetProperty("cyclesPlayed").GetInt32() >= 4);

        // 2. Public room settling BEFORE Cycle 4 (targetCycle: 1) must NOT record metrics or hero stats
        var shortRoom = await connA.InvokeAsync<JsonElement>("CreateRoom", "فریدون", "rakhsh", "advanced", true);
        var shortCode = shortRoom.GetProperty("roomCode").GetString()!;
        await connB.InvokeAsync<JsonElement>("JoinRoom", shortCode, "زال", "gorz");
        var shortSummary = await DriveTwoPlayerMatchToCycleAndSettleAsync(connA, connB, shortCode, targetCycle: 1, summaryEvents);
        Assert.True(shortSummary.GetProperty("cyclesPlayed").GetInt32() < 4);

        var statsResp = await clientA.GetAsync("/api/heroes/stats");
        statsResp.EnsureSuccessStatusCode();
        var stats = await statsResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var rakhsh = stats.GetProperty("heroes").EnumerateArray().First(h => h.GetProperty("heroId").GetString() == "rakhsh");
        Assert.Equal(0, rakhsh.GetProperty("matchesPlayed").GetInt32());

        var weeklyResp = await clientA.GetAsync("/api/analytics/weekly-farrah");
        weeklyResp.EnsureSuccessStatusCode();
        var weekly = await weeklyResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(0, weekly.GetProperty("totalFarrahXp").GetInt32());
        Assert.All(weekly.GetProperty("days").EnumerateArray(), d => Assert.Equal(0, d.GetProperty("farrahXp").GetInt32()));
    }

    [Fact]
    public async Task WeeklyFarrahChart_UsesAsiaTehranDate_SatToFriWindow_PeakDay_AndGrowthPercentVsPreviousWeek()
    {
        // Login before advancing FakeTime so JWT stays valid against wall clock
        var (_, tokenA) = await LoginGuestAsync("سیاوش");
        var (_, tokenB) = await LoginGuestAsync("بیژن");

        using var clientA = CreateAuthedClient(tokenA);
        using var clientB = CreateAuthedClient(tokenB);

        (await clientA.PostAsJsonAsync("/api/profile/starter-heroes", new { heroIds = new[] { "rakhsh", "gorz", "jam", "arash" } })).EnsureSuccessStatusCode();
        (await clientB.PostAsJsonAsync("/api/profile/starter-heroes", new { heroIds = new[] { "rakhsh", "gorz", "simurgh", "kaveh" } })).EnsureSuccessStatusCode();

        await using var connA = BuildHub(tokenA);
        await using var connB = BuildHub(tokenB);
        var summaryEvents = new ConcurrentQueue<JsonElement>();
        connA.On<JsonElement>("MatchSummaryReady", evt => summaryEvents.Enqueue(evt));
        await connA.StartAsync();
        await connB.StartAsync();

        // Advance to next Wednesday 10:00 UTC (Previous Persian week)
        var nowUtc = _factory.FakeTime.GetUtcNow();
        var daysToWed = ((int)DayOfWeek.Wednesday - (int)nowUtc.DayOfWeek + 7) % 7;
        if (daysToWed == 0 && nowUtc.Hour >= 10) daysToWed = 7;
        var prevWedUtc = new DateTimeOffset(nowUtc.UtcDateTime.Date.AddDays(daysToWed).AddHours(10), TimeSpan.Zero);
        _factory.FakeTime.Advance(prevWedUtc - nowUtc);

        async Task PlayValidPublicMatchAsync()
        {
            var created = await connA.InvokeAsync<JsonElement>("CreateRoom", "سیاوش", "rakhsh", "advanced", true);
            var code = created.GetProperty("roomCode").GetString()!;
            await connB.InvokeAsync<JsonElement>("JoinRoom", code, "بیژن", "gorz");
            var summary = await DriveTwoPlayerMatchToCycleAndSettleAsync(connA, connB, code, targetCycle: 4, summaryEvents);
            Assert.True(summary.GetProperty("cyclesPlayed").GetInt32() >= 4);
        }

        // 1 match in previous Persian week (Wednesday)
        await PlayValidPublicMatchAsync();

        // Advance to Friday 20:45 UTC => Saturday 00:15 Asia/Tehran (UTC+03:30), i.e., start of CURRENT Persian week!
        var friLateUtc = prevWedUtc.AddDays(2).Date.AddHours(20).AddMinutes(45);
        _factory.FakeTime.Advance(new DateTimeOffset(friLateUtc, TimeSpan.Zero) - _factory.FakeTime.GetUtcNow());
        var expectedSaturdayDate = DateOnly.FromDateTime(friLateUtc.Date.AddDays(1));
        var expectedFridayDate = expectedSaturdayDate.AddDays(6);

        // 1 match right after Tehran midnight on Saturday
        await PlayValidPublicMatchAsync();

        // Advance to Tuesday 12:00 UTC (DayIndex = 3 in Sat..Fri Persian week) and play 2 matches so Tuesday is strictly peak
        var tueNoonUtc = expectedSaturdayDate.AddDays(3).ToDateTime(new TimeOnly(12, 0), DateTimeKind.Utc);
        _factory.FakeTime.Advance(new DateTimeOffset(tueNoonUtc, TimeSpan.Zero) - _factory.FakeTime.GetUtcNow());
        await PlayValidPublicMatchAsync();
        await PlayValidPublicMatchAsync();

        var weeklyResp = await clientA.GetAsync("/api/analytics/weekly-farrah");
        weeklyResp.EnsureSuccessStatusCode();
        var weekly = await weeklyResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);

        Assert.Equal(expectedSaturdayDate.ToString("yyyy-MM-dd"), weekly.GetProperty("weekStartTehranDate").GetString());
        Assert.Equal(expectedFridayDate.ToString("yyyy-MM-dd"), weekly.GetProperty("weekEndTehranDate").GetString());

        var days = weekly.GetProperty("days").EnumerateArray().ToList();
        Assert.Equal(7, days.Count);
        Assert.Equal(new[] { "ش", "ی", "د", "س", "چ", "پ", "ج" }, days.Select(d => d.GetProperty("shortLabel").GetString()).ToArray());

        // Saturday (index 0) must have captured the Friday 20:45 UTC match via Asia/Tehran conversion!
        Assert.Equal(expectedSaturdayDate.ToString("yyyy-MM-dd"), days[0].GetProperty("tehranDate").GetString());
        Assert.Equal(1, days[0].GetProperty("matchesCompleted").GetInt32());
        Assert.True(days[0].GetProperty("farrahXp").GetInt32() > 0);

        // Tuesday (index 3) must be Peak and Today with 2 completed matches
        Assert.Equal(2, days[3].GetProperty("matchesCompleted").GetInt32());
        Assert.True(days[3].GetProperty("isPeak").GetBoolean());
        Assert.True(days[3].GetProperty("isToday").GetBoolean());
        Assert.Equal(days[3].GetProperty("tehranDate").GetString(), weekly.GetProperty("peakDay").GetProperty("tehranDate").GetString());

        // Growth percent vs previous week must be positive and match formula
        var prevXp = weekly.GetProperty("previousWeekFarrahXp").GetInt32();
        var curXp = weekly.GetProperty("totalFarrahXp").GetInt32();
        var growth = weekly.GetProperty("growthPercent").GetDouble();
        Assert.True(prevXp > 0);
        Assert.True(curXp > prevXp);
        Assert.Equal(Math.Round((curXp - prevXp) * 100.0 / prevXp, 1), growth);
    }
}
