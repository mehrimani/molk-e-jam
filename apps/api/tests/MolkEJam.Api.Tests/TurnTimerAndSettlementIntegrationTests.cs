using System.Collections.Concurrent;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;

namespace MolkEJam.Api.Tests;

public sealed class TurnTimerAndSettlementIntegrationTests : IAsyncLifetime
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

    private async Task<string> LoginGuestAsync(string displayName)
    {
        using var client = _factory.CreateClient();
        var resp = await client.PostAsJsonAsync("/api/auth/guest", new { deviceId = $"dev-{Guid.NewGuid():N}", displayName });
        resp.EnsureSuccessStatusCode();
        var payload = await resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        return payload.GetProperty("accessToken").GetString()!;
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
    public async Task StartMatch_BroadcastsTurnTimerStarted_35sMainTurn_And15sSubDecision()
    {
        var tokenA = await LoginGuestAsync("رستم");
        var tokenB = await LoginGuestAsync("سهراب");

        await using var connA = BuildHub(tokenA);
        await using var connB = BuildHub(tokenB);

        var timerEvents = new ConcurrentQueue<JsonElement>();
        connA.On<JsonElement>("TurnTimerStarted", evt => timerEvents.Enqueue(evt));

        await connA.StartAsync();
        await connB.StartAsync();

        var created = await connA.InvokeAsync<JsonElement>("CreateRoom", "رستم", "rakhsh", "advanced", true);
        var roomCode = created.GetProperty("roomCode").GetString()!;
        await connB.InvokeAsync<JsonElement>("JoinRoom", roomCode, "سهراب", "gorz");

        var beforeStart = _factory.FakeTime.GetUtcNow().UtcDateTime;
        await connA.InvokeAsync("StartMatch", roomCode, 0);

        // Expect TurnTimerStarted for p1 pre_roll with 35s duration
        var mainTimer = await WaitForEventAsync(timerEvents, e => e.GetProperty("phase").GetString() == "pre_roll");
        Assert.Equal("p1", mainTimer.GetProperty("playerId").GetString());
        Assert.Equal(35, mainTimer.GetProperty("durationSeconds").GetInt32());
        Assert.False(mainTimer.GetProperty("isSubDecision").GetBoolean());
        var matchId = mainTimer.GetProperty("matchId").GetGuid();
        Assert.NotEqual(Guid.Empty, matchId);

        var endsAt = mainTimer.GetProperty("endsAtUtc").GetDateTime();
        Assert.Equal(35, Math.Round((endsAt - beforeStart).TotalSeconds));

        // Drive turns until we enter a sub-decision phase (auction or card_drawn) and verify 15s timer
        JsonElement? latestState = null;
        connA.On<JsonElement>("StateUpdated", s => latestState = s);

        JsonElement? subTimer = null;
        for (var attempt = 0; attempt < 10 && subTimer is null; attempt++)
        {
            var actingConn = latestState.HasValue && latestState.Value.GetProperty("currentPlayerIndex").GetInt32() == 1
                ? connB
                : connA;

            await actingConn.InvokeAsync("SendIntent", roomCode, new { type = "START_ROLL" });
            await Task.Delay(30);

            if (latestState?.GetProperty("phase").GetString() == "dice_decision")
            {
                await actingConn.InvokeAsync("SendIntent", roomCode, new { type = "CONFIRM_DICE_MOVE" });
                await Task.Delay(30);
            }

            var phase = latestState?.GetProperty("phase").GetString();
            if (phase == "landed_unowned")
            {
                await actingConn.InvokeAsync("SendIntent", roomCode, new { type = "DECLINE_TO_AUCTION" });
                subTimer = await WaitForEventAsync(timerEvents, e => e.GetProperty("phase").GetString() == "auction");
                break;
            }

            if (phase is "card_drawn" or "rent_decision" or "duel_offer" or "duel_resolve" or "auction")
            {
                subTimer = await WaitForEventAsync(timerEvents, e => e.GetProperty("isSubDecision").GetBoolean());
                break;
            }

            if (phase == "post_action")
            {
                await actingConn.InvokeAsync("SendIntent", roomCode, new { type = "END_TURN" });
                await Task.Delay(30);
            }
        }

        Assert.NotNull(subTimer);
        Assert.Equal(15, subTimer!.Value.GetProperty("durationSeconds").GetInt32());
        Assert.True(subTimer.Value.GetProperty("isSubDecision").GetBoolean());
    }

    [Fact]
    public async Task ConsecutiveTimeouts_FirstExecutesSafeAutoAction_SecondActivatesBotTakeover_AndPlayerCanReclaimControl()
    {
        var tokenA = await LoginGuestAsync("رستم");
        var tokenB = await LoginGuestAsync("سهراب");

        await using var connA = BuildHub(tokenA);
        await using var connB = BuildHub(tokenB);

        var timerEvents = new ConcurrentQueue<JsonElement>();
        var stateEvents = new ConcurrentQueue<JsonElement>();
        var takeoverEvents = new ConcurrentQueue<JsonElement>();

        connA.On<JsonElement>("TurnTimerStarted", evt => timerEvents.Enqueue(evt));
        connA.On<JsonElement>("StateUpdated", s => stateEvents.Enqueue(s));
        connA.On<JsonElement>("BotTakeoverActivated", evt => takeoverEvents.Enqueue(evt));

        await connA.StartAsync();
        await connB.StartAsync();

        var created = await connA.InvokeAsync<JsonElement>("CreateRoom", "رستم", "rakhsh", "advanced", true);
        var roomCode = created.GetProperty("roomCode").GetString()!;
        await connB.InvokeAsync<JsonElement>("JoinRoom", roomCode, "سهراب", "gorz");
        await connA.InvokeAsync("StartMatch", roomCode, 0);

        // Wait for initial 35s pre_roll timer for p1
        await WaitForEventAsync(timerEvents, e => e.GetProperty("phase").GetString() == "pre_roll" && e.GetProperty("playerId").GetString() == "p1");

        // 1st timeout: advance 35s -> safe auto-action (START_ROLL) runs, p1 moves to dice_decision, NO BotTakeover yet
        _factory.FakeTime.Advance(TimeSpan.FromSeconds(35));

        var afterFirstTimeout = await WaitForEventAsync(stateEvents, s => s.GetProperty("phase").GetString() != "pre_roll");
        var p1AfterFirst = afterFirstTimeout.GetProperty("players").EnumerateArray().First(p => p.GetProperty("id").GetString() == "p1");
        Assert.False(p1AfterFirst.GetProperty("isAI").GetBoolean());
        Assert.False(p1AfterFirst.GetProperty("botTakeover").GetBoolean());
        Assert.Empty(takeoverEvents);

        // Wait for p1's next timer (dice_decision, 35s)
        var secondTimer = await WaitForEventAsync(timerEvents, e =>
            e.GetProperty("playerId").GetString() == "p1" &&
            e.GetProperty("phase").GetString() != "pre_roll");

        // 2nd consecutive timeout: advance by the second timer's duration -> BotTakeover activates!
        var secondDuration = secondTimer.GetProperty("durationSeconds").GetInt32();
        _factory.FakeTime.Advance(TimeSpan.FromSeconds(secondDuration));

        var takeoverEvt = await WaitForEventAsync(takeoverEvents, e => e.GetProperty("playerId").GetString() == "p1");
        Assert.Equal("consecutive_timeouts", takeoverEvt.GetProperty("reason").GetString());

        var afterSecondTimeout = await WaitForEventAsync(stateEvents, s =>
            s.GetProperty("players").EnumerateArray().First(p => p.GetProperty("id").GetString() == "p1").GetProperty("botTakeover").GetBoolean());
        var p1AfterSecond = afterSecondTimeout.GetProperty("players").EnumerateArray().First(p => p.GetProperty("id").GetString() == "p1");
        Assert.True(p1AfterSecond.GetProperty("isAI").GetBoolean());
        Assert.True(p1AfterSecond.GetProperty("botTakeover").GetBoolean());

        // Player 1 returns and reclaims control
        while (stateEvents.TryDequeue(out _)) { }
        await connA.InvokeAsync("ReclaimControl", roomCode);

        var afterReclaim = await WaitForEventAsync(stateEvents, s =>
            !s.GetProperty("players").EnumerateArray().First(p => p.GetProperty("id").GetString() == "p1").GetProperty("botTakeover").GetBoolean());
        var p1Reclaimed = afterReclaim.GetProperty("players").EnumerateArray().First(p => p.GetProperty("id").GetString() == "p1");
        Assert.False(p1Reclaimed.GetProperty("isAI").GetBoolean());
        Assert.False(p1Reclaimed.GetProperty("botTakeover").GetBoolean());
    }

    [Fact]
    public async Task DisconnectFor60Seconds_ActivatesBotTakeover_AndReconnectReclaimsControl()
    {
        var tokenA = await LoginGuestAsync("رستم");
        var tokenB = await LoginGuestAsync("سهراب");

        await using var connA = BuildHub(tokenA);
        var connB = BuildHub(tokenB);

        var disconnectedEvents = new ConcurrentQueue<JsonElement>();
        var takeoverEvents = new ConcurrentQueue<JsonElement>();
        var stateEvents = new ConcurrentQueue<JsonElement>();

        connA.On<JsonElement>("PlayerDisconnected", evt => disconnectedEvents.Enqueue(evt));
        connA.On<JsonElement>("BotTakeoverActivated", evt => takeoverEvents.Enqueue(evt));
        connA.On<JsonElement>("StateUpdated", s => stateEvents.Enqueue(s));

        await connA.StartAsync();
        await connB.StartAsync();

        var created = await connA.InvokeAsync<JsonElement>("CreateRoom", "رستم", "rakhsh", "advanced", true);
        var roomCode = created.GetProperty("roomCode").GetString()!;
        await connB.InvokeAsync<JsonElement>("JoinRoom", roomCode, "سهراب", "gorz");
        await connA.InvokeAsync("StartMatch", roomCode, 0);

        // Player B disconnects
        await connB.StopAsync();
        await connB.DisposeAsync();

        var discEvt = await WaitForEventAsync(disconnectedEvents, e => e.GetProperty("playerId").GetString() == "p2");
        Assert.Equal(60, discEvt.GetProperty("botTakeoverSeconds").GetInt32());

        // Advance 30s -> should NOT trigger disconnect takeover yet
        _factory.FakeTime.Advance(TimeSpan.FromSeconds(30));
        await Task.Delay(50);
        Assert.DoesNotContain(takeoverEvents, e => e.GetProperty("playerId").GetString() == "p2");

        // Advance another 35s (total 65s >= 60s) -> DisconnectBotMonitor activates BotTakeover for p2
        _factory.FakeTime.Advance(TimeSpan.FromSeconds(35));

        var takeoverEvt = await WaitForEventAsync(takeoverEvents, e => e.GetProperty("playerId").GetString() == "p2");
        Assert.Equal("disconnect_timeout", takeoverEvt.GetProperty("reason").GetString());

        var takenOverState = await WaitForEventAsync(stateEvents, s =>
            s.GetProperty("players").EnumerateArray().First(p => p.GetProperty("id").GetString() == "p2").GetProperty("botTakeover").GetBoolean());
        var p2Bot = takenOverState.GetProperty("players").EnumerateArray().First(p => p.GetProperty("id").GetString() == "p2");
        Assert.True(p2Bot.GetProperty("isAI").GetBoolean());
        Assert.False(p2Bot.GetProperty("connected").GetBoolean());

        // Player B reconnects via JoinRoom and reclaims control
        while (stateEvents.TryDequeue(out _)) { }
        await using var connBReconnect = BuildHub(tokenB);
        await connBReconnect.StartAsync();
        var rejoined = await connBReconnect.InvokeAsync<JsonElement>("JoinRoom", roomCode, "سهراب", "gorz");
        Assert.True(rejoined.GetProperty("reconnected").GetBoolean());
        Assert.Equal("p2", rejoined.GetProperty("playerId").GetString());

        var reclaimedState = await WaitForEventAsync(stateEvents, s =>
            s.GetProperty("players").EnumerateArray().First(p => p.GetProperty("id").GetString() == "p2").GetProperty("connected").GetBoolean());
        var p2Human = reclaimedState.GetProperty("players").EnumerateArray().First(p => p.GetProperty("id").GetString() == "p2");
        Assert.True(p2Human.GetProperty("connected").GetBoolean());
        Assert.False(p2Human.GetProperty("isAI").GetBoolean());
        Assert.False(p2Human.GetProperty("botTakeover").GetBoolean());
    }

    [Fact]
    public async Task MatchGameOver_SettlesIdempotentlyOnce_BroadcastsMatchSummaryReady_WithoutDuplicateHistoryRows()
    {
        var tokenA = await LoginGuestAsync("رستم");
        var tokenB = await LoginGuestAsync("سهراب");

        await using var connA = BuildHub(tokenA);
        await using var connB = BuildHub(tokenB);

        var summaryEvents = new ConcurrentQueue<JsonElement>();
        connA.On<JsonElement>("MatchSummaryReady", evt => summaryEvents.Enqueue(evt));

        await connA.StartAsync();
        await connB.StartAsync();

        var created = await connA.InvokeAsync<JsonElement>("CreateRoom", "رستم", "rakhsh", "advanced", true);
        var roomCode = created.GetProperty("roomCode").GetString()!;
        await connB.InvokeAsync<JsonElement>("JoinRoom", roomCode, "سهراب", "gorz");
        await connA.InvokeAsync("StartMatch", roomCode, 0);

        // Drain p1's 1500 starting gold via 16x FORM_PACT + BREAK_PACT (100 gold penalty each) to enter debt, then declare bankruptcy
        for (var i = 0; i < 16; i++)
        {
            await connA.InvokeAsync("SendIntent", roomCode, new { type = "FORM_PACT", partnerId = "p2" });
            await connA.InvokeAsync("SendIntent", roomCode, new { type = "BREAK_PACT", partnerId = "p2" });
        }
        await connA.InvokeAsync("SendIntent", roomCode, new { type = "DECLARE_BANKRUPTCY" });

        // Expect MatchSummaryReady broadcast
        var summary = await WaitForEventAsync(summaryEvents, e => e.GetProperty("roomCode").GetString() == roomCode);
        var matchId = summary.GetProperty("matchId").GetGuid();
        Assert.NotEqual(Guid.Empty, matchId);
        Assert.Equal("p2", summary.GetProperty("winnerPlayerId").GetString());
        Assert.Equal("سهراب", summary.GetProperty("winnerName").GetString());
        Assert.Equal(2, summary.GetProperty("standings").GetArrayLength());

        // Attempt redundant settlement & post-game intent -> must be idempotent no-op
        var rooms = _factory.Services.GetRequiredService<MolkEJam.Api.Services.RoomManager>();
        var settlement = _factory.Services.GetRequiredService<MolkEJam.Api.Services.IMatchSettlementService>();
        var room = rooms.GetRoom(roomCode)!;
        Assert.True(room.Settled);
        Assert.Equal(matchId, room.MatchId);

        var secondSettlement = await settlement.SettleIfGameOverAsync(room);
        Assert.Null(secondSettlement);

        await connA.InvokeAsync("SendIntent", roomCode, new { type = "END_TURN" });
        await Task.Delay(100);

        // Still only 1 MatchSummaryReady event received
        Assert.Single(summaryEvents);

        // GET /api/history has exactly 1 row for this MatchId
        using var client = _factory.CreateClient();
        var history = await client.GetFromJsonAsync<List<JsonElement>>("/api/history", JsonOpts);
        Assert.NotNull(history);
        var matchingRows = history!.Where(h => h.GetProperty("matchId").GetGuid() == matchId).ToList();
        Assert.Single(matchingRows);
        Assert.Equal(roomCode, matchingRows[0].GetProperty("roomCode").GetString());
    }
}
