using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using MolkEJam.Api.Data;
using MolkEJam.Api.Services;
using MolkEJam.Engine;

namespace MolkEJam.Api.Tests;

public sealed class LiveEventsIntegrationTests : IAsyncLifetime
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

    private async Task<(HttpClient Client, string Token, string UserId)> LoginGuestAsync(string displayName)
    {
        var client = _factory.CreateClient();
        var resp = await client.PostAsJsonAsync("/api/auth/guest", new { deviceId = $"dev-{Guid.NewGuid():N}", displayName });
        resp.EnsureSuccessStatusCode();
        var payload = await resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var token = payload.GetProperty("accessToken").GetString()!;
        var userId = payload.GetProperty("userId").GetString()!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return (client, token, userId);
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
    public async Task GetActiveEvent_SelectsEventByTimeProvider_AndSwitchesDataDrivenEvents()
    {
        var login = await LoginGuestAsync("رستم");
        using var client = login.Client;

        // 1) Default seeded event is active immediately
        var resp = await client.GetAsync("/api/events/active");
        Assert.Equal(HttpStatusCode.OK, resp.StatusCode);

        var body = await resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.True(body.GetProperty("active").GetBoolean());
        var ev = body.GetProperty("event");
        Assert.Equal("shab-e-div-e-sepid", ev.GetProperty("id").GetString());
        Assert.Contains("شبِ دیوِ سپید", ev.GetProperty("titleFa").GetString());
        Assert.True(ev.GetProperty("remainingSeconds").GetInt64() > 0);
        Assert.Equal(2.0, ev.GetProperty("modifier").GetProperty("duelStakeMultiplier").GetDouble());
        Assert.Equal(2, ev.GetProperty("modifier").GetProperty("startingHaftKhan").GetInt32());
        Assert.Equal(3, ev.GetProperty("milestones").GetArrayLength());

        // 2) Add a future data-driven event ("شبِ آتشکدهٔ آذرگشنسب") to the DB
        var nowUtc = _factory.FakeTime.GetUtcNow().UtcDateTime;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.LiveEvents.Add(new LiveEventEntity
            {
                Id = "shab-e-atashkadeh",
                TitleFa = "شبِ آتشکدهٔ آذرگشنسب",
                SubtitleFa = "راهداری منابع ایزدی ۱.۵ برابر",
                BannerAssetKey = "tile_28_mehr",
                RecommendedTheme = "atash",
                StartsAtUtc = nowUtc.AddDays(10),
                EndsAtUtc = nowUtc.AddDays(15),
                EventModifierJson = JsonSerializer.Serialize(new EventModifier
                {
                    EventId = "shab-e-atashkadeh",
                    EventName = "شبِ آتشکدهٔ آذرگشنسب",
                    UtilityRentMultiplier = 1.5
                }),
                MilestonesJson = JsonSerializer.Serialize(new[]
                {
                    new LiveEventMilestoneDef(0, 500, "شعلهٔ نخست", WalletCurrencies.TreasuryGold, 250, null)
                }),
                PointsForParticipation = 250,
                PointsForVictory = 500,
                IsEnabled = true
            });
            await db.SaveChangesAsync();
        }

        // 3) Advance time past default event end (day +8) -> no active event
        _factory.FakeTime.Advance(TimeSpan.FromDays(8));
        var betweenResp = await client.GetFromJsonAsync<JsonElement>("/api/events/active", JsonOpts);
        Assert.False(betweenResp.GetProperty("active").GetBoolean());
        Assert.Equal(JsonValueKind.Null, betweenResp.GetProperty("event").ValueKind);

        // 4) Advance time into second event window (day +11) -> second event becomes active
        _factory.FakeTime.Advance(TimeSpan.FromDays(3));
        var secondResp = await client.GetFromJsonAsync<JsonElement>("/api/events/active", JsonOpts);
        Assert.True(secondResp.GetProperty("active").GetBoolean());
        var ev2 = secondResp.GetProperty("event");
        Assert.Equal("shab-e-atashkadeh", ev2.GetProperty("id").GetString());
        Assert.Equal(1.5, ev2.GetProperty("modifier").GetProperty("utilityRentMultiplier").GetDouble());
    }

    [Fact]
    public async Task PlayEvent_CreatesRoomWithEventModifier_AndRejectsInactiveEvent()
    {
        var login = await LoginGuestAsync("گردآفرید");
        using var client = login.Client;

        var playResp = await client.PostAsJsonAsync("/api/events/shab-e-div-e-sepid/play", new { tokenId = "rakhsh" });
        Assert.Equal(HttpStatusCode.OK, playResp.StatusCode);

        var started = await playResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("shab-e-div-e-sepid", started.GetProperty("eventId").GetString());
        var state = started.GetProperty("state");
        var mod = state.GetProperty("ruleset").GetProperty("eventModifier");
        Assert.Equal(2.0, mod.GetProperty("duelStakeMultiplier").GetDouble());
        Assert.Equal(2, mod.GetProperty("startingHaftKhan").GetInt32());

        var players = state.GetProperty("players").EnumerateArray().ToList();
        Assert.True(players.Count >= 2);
        Assert.All(players, p => Assert.Equal(2, p.GetProperty("haftKhan").GetInt32()));

        // Unknown event returns 404
        var unknownResp = await client.PostAsJsonAsync("/api/events/does-not-exist/play", new { tokenId = "rakhsh" });
        Assert.Equal(HttpStatusCode.NotFound, unknownResp.StatusCode);
    }

    [Fact]
    public async Task EventMatchSettlement_EnforcesCycle4AntiFarming_GrantsPoints_AndClaimsMilestoneIdempotently()
    {
        var login = await LoginGuestAsync("سهراب");
        using var client = login.Client;

        await using var conn = BuildHub(login.Token);
        var summaries = new ConcurrentQueue<JsonElement>();
        conn.On<JsonElement>("MatchSummaryReady", evt => summaries.Enqueue(evt));
        await conn.StartAsync();

        // 1) Short match (Cycle = 1 < 4) -> anti-farming: 0 epic points awarded
        var shortPlay = await client.PostAsJsonAsync("/api/events/shab-e-div-e-sepid/play", new { tokenId = "rakhsh" });
        shortPlay.EnsureSuccessStatusCode();
        var shortRoomCode = (await shortPlay.Content.ReadFromJsonAsync<JsonElement>(JsonOpts)).GetProperty("roomCode").GetString()!;

        await conn.InvokeAsync<JsonElement>("JoinRoom", shortRoomCode, "سهراب", "rakhsh");
        await DriveHumanVictoryAsync(conn, shortRoomCode, cycle: 1);
        var shortSummary = await WaitForEventAsync(summaries, s => s.GetProperty("roomCode").GetString() == shortRoomCode);
        Assert.Equal("p1", shortSummary.GetProperty("winnerPlayerId").GetString());

        var afterShort = await client.GetFromJsonAsync<JsonElement>("/api/events/active", JsonOpts);
        Assert.Equal(0, afterShort.GetProperty("event").GetProperty("epicPoints").GetInt32());

        // 2) Valid match (Cycle = 4 >= 4) -> human wins -> +500 epic points -> milestone 0 unlocked
        var validPlay = await client.PostAsJsonAsync("/api/events/shab-e-div-e-sepid/play", new { tokenId = "rakhsh" });
        validPlay.EnsureSuccessStatusCode();
        var validRoomCode = (await validPlay.Content.ReadFromJsonAsync<JsonElement>(JsonOpts)).GetProperty("roomCode").GetString()!;

        await conn.InvokeAsync<JsonElement>("JoinRoom", validRoomCode, "سهراب", "rakhsh");
        await DriveHumanVictoryAsync(conn, validRoomCode, cycle: 4);
        var validSummary = await WaitForEventAsync(summaries, s => s.GetProperty("roomCode").GetString() == validRoomCode);
        Assert.Equal("p1", validSummary.GetProperty("winnerPlayerId").GetString());

        var afterValid = await client.GetFromJsonAsync<JsonElement>("/api/events/active", JsonOpts);
        var ev = afterValid.GetProperty("event");
        Assert.Equal(500, ev.GetProperty("epicPoints").GetInt32());
        Assert.True(ev.GetProperty("milestones")[0].GetProperty("unlocked").GetBoolean());
        Assert.False(ev.GetProperty("milestones")[0].GetProperty("claimed").GetBoolean());
        Assert.False(ev.GetProperty("milestones")[1].GetProperty("unlocked").GetBoolean());

        // 3) Claiming locked milestone 1 -> 400 BadRequest
        var lockedClaim = await client.PostAsync("/api/events/shab-e-div-e-sepid/milestones/1/claim", null);
        Assert.Equal(HttpStatusCode.BadRequest, lockedClaim.StatusCode);

        // 4) Claiming unlocked milestone 0 -> 200 OK, credits 300 treasury gold
        var claim1 = await client.PostAsync("/api/events/shab-e-div-e-sepid/milestones/0/claim", null);
        Assert.Equal(HttpStatusCode.OK, claim1.StatusCode);
        var claim1Body = await claim1.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.False(claim1Body.GetProperty("alreadyClaimed").GetBoolean());
        Assert.Equal(300, claim1Body.GetProperty("rewardAmount").GetInt32());
        Assert.Equal(300, claim1Body.GetProperty("wallet").GetProperty("treasuryGold").GetInt32());

        // 5) Re-claiming milestone 0 is idempotent -> 200 OK, alreadyClaimed = true, balance unchanged
        var claim2 = await client.PostAsync("/api/events/shab-e-div-e-sepid/milestones/0/claim", null);
        Assert.Equal(HttpStatusCode.OK, claim2.StatusCode);
        var claim2Body = await claim2.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.True(claim2Body.GetProperty("alreadyClaimed").GetBoolean());
        Assert.Equal(300, claim2Body.GetProperty("wallet").GetProperty("treasuryGold").GetInt32());

        var ledger = await client.GetFromJsonAsync<JsonElement>("/api/wallet/transactions", JsonOpts);
        Assert.Equal(1, ledger.GetProperty("transactions").GetArrayLength());
    }

    private async Task DriveHumanVictoryAsync(HubConnection conn, string roomCode, int cycle)
    {
        var rooms = _factory.Services.GetRequiredService<RoomManager>();
        var room = rooms.GetRoom(roomCode)!;
        await room.Gate.WaitAsync();
        try
        {
            var state = room.State!;
            state.Cycle = cycle;
            var p1 = state.Players[0];
            p1.Money = 9000;
            foreach (var tileId in new[] { 1, 3, 6, 8, 9 })
            {
                state.Properties[tileId].OwnerId = "p1";
                state.Properties[tileId].Level = 4;
            }
            state.BankCaravanserais = 12;
        }
        finally
        {
            room.Gate.Release();
        }

        await conn.InvokeAsync("SendIntent", roomCode, new { type = "BUILD", tileId = 1 });
        await conn.InvokeAsync("SendIntent", roomCode, new { type = "BUILD", tileId = 3 });
        await conn.InvokeAsync("SendIntent", roomCode, new { type = "BUILD", tileId = 6 });
    }
}
