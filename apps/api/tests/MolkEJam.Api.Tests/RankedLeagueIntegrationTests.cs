using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MolkEJam.Api.Data;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Tests;

public sealed class RankedLeagueIntegrationTests : IAsyncLifetime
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
        return (payload.GetProperty("userId").GetString()!, payload.GetProperty("accessToken").GetString()!);
    }

    private HttpClient CreateAuthClient(string jwt)
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", jwt);
        return client;
    }

    private HubConnection BuildPresenceHub(string jwt) => new HubConnectionBuilder()
        .WithUrl(new Uri(_factory.Server.BaseAddress, "/hubs/presence"), options =>
        {
            options.Transports = HttpTransportType.LongPolling;
            options.HttpMessageHandlerFactory = _ => _factory.Server.CreateHandler();
            options.AccessTokenProvider = () => Task.FromResult<string?>(jwt);
        })
        .Build();

    private HubConnection BuildGameHub(string jwt) => new HubConnectionBuilder()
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

    private async Task SetUserMmrAsync(string userId, int mmr)
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var profile = await db.PlayerProfiles.FirstAsync(p => p.UserId == userId);
        profile.Mmr = mmr;
        await db.SaveChangesAsync();
    }

    [Fact]
    public async Task PresenceHub_SoloQueueRanked_RejectsParty_AndMatches4HumansWithMmrExpansion()
    {
        var (u1, t1) = await LoginGuestAsync("رستم");
        var (u2, t2) = await LoginGuestAsync("سهراب");
        var (u3, t3) = await LoginGuestAsync("کیخسرو");
        var (u4, t4) = await LoginGuestAsync("گردآفرید");

        // Widen u4 MMR to 1350 (spread = 350 > initial 150)
        await SetUserMmrAsync(u4, 1350);

        await using var p1 = BuildPresenceHub(t1);
        await using var p2 = BuildPresenceHub(t2);
        await using var p3 = BuildPresenceHub(t3);
        await using var p4 = BuildPresenceHub(t4);

        var found1 = new ConcurrentQueue<JsonElement>();
        var found2 = new ConcurrentQueue<JsonElement>();
        var found3 = new ConcurrentQueue<JsonElement>();
        var found4 = new ConcurrentQueue<JsonElement>();
        p1.On<JsonElement>("MatchFound", e => found1.Enqueue(e));
        p2.On<JsonElement>("MatchFound", e => found2.Enqueue(e));
        p3.On<JsonElement>("MatchFound", e => found3.Enqueue(e));
        p4.On<JsonElement>("MatchFound", e => found4.Enqueue(e));

        await p1.StartAsync();
        await p2.StartAsync();
        await p3.StartAsync();
        await p4.StartAsync();

        // Party entry must be rejected in Solo Queue Ranked
        await Assert.ThrowsAsync<HubException>(() => p1.InvokeAsync("JoinRankedQueue", "rakhsh", "party-forbidden"));

        // Solo queue entries succeed
        await p1.InvokeAsync("JoinRankedQueue", "rakhsh", (string?)null);
        await p2.InvokeAsync("JoinRankedQueue", "gorz", (string?)null);
        await p3.InvokeAsync("JoinRankedQueue", "jam", (string?)null);
        await p4.InvokeAsync("JoinRankedQueue", "arash", (string?)null);

        // At t=0s, spread 350 > initial 150 -> should NOT have matched yet
        await Task.Delay(100);
        Assert.Empty(found1);

        // Advance FakeTime by 35s -> MMR range expands (>= 350) and worker forms 4-player match
        _factory.FakeTime.Advance(TimeSpan.FromSeconds(35));

        var m1 = await WaitForEventAsync(found1, _ => true);
        var m2 = await WaitForEventAsync(found2, _ => true);
        var m3 = await WaitForEventAsync(found3, _ => true);
        var m4 = await WaitForEventAsync(found4, _ => true);

        var roomCode = m1.GetProperty("roomCode").GetString()!;
        Assert.Equal(roomCode, m2.GetProperty("roomCode").GetString());
        Assert.Equal(roomCode, m3.GetProperty("roomCode").GetString());
        Assert.Equal(roomCode, m4.GetProperty("roomCode").GetString());
        Assert.True(m1.GetProperty("isRanked").GetBoolean());
        Assert.Equal("advanced", m1.GetProperty("mode").GetString());
        Assert.Equal(4, m1.GetProperty("players").GetArrayLength());

        // Verify room state on server: 4 humans, 0 bots, IsRanked = true
        var rooms = _factory.Services.GetRequiredService<RoomManager>();
        var room = rooms.GetRoom(roomCode);
        Assert.NotNull(room);
        Assert.True(room!.IsRanked);
        Assert.True(room.Started);
        Assert.NotNull(room.State);
        Assert.True(room.State!.Ruleset.IsRanked);
        Assert.Equal(4, room.State.Players.Count);
        Assert.All(room.State.Players, p => Assert.False(p.IsAI));
    }

    [Fact]
    public async Task RankedSettlement_UpdatesMultiPlayerMmr_LeagueTier_AndLeaderboard()
    {
        var (u1, t1) = await LoginGuestAsync("پهلوان اول");
        var (u2, t2) = await LoginGuestAsync("پهلوان دوم");
        var (u3, t3) = await LoginGuestAsync("پهلوان سوم");
        var (u4, t4) = await LoginGuestAsync("پهلوان چهارم");

        await using var p1 = BuildPresenceHub(t1);
        await using var p2 = BuildPresenceHub(t2);
        await using var p3 = BuildPresenceHub(t3);
        await using var p4 = BuildPresenceHub(t4);

        var found1 = new ConcurrentQueue<JsonElement>();
        p1.On<JsonElement>("MatchFound", e => found1.Enqueue(e));

        await p1.StartAsync();
        await p2.StartAsync();
        await p3.StartAsync();
        await p4.StartAsync();

        await p1.InvokeAsync("JoinRankedQueue", "kaveh", (string?)null);
        await p2.InvokeAsync("JoinRankedQueue", "gorz", (string?)null);
        await p3.InvokeAsync("JoinRankedQueue", "jam", (string?)null);
        await p4.InvokeAsync("JoinRankedQueue", "taj", (string?)null);

        var matchFound = await WaitForEventAsync(found1, _ => true);
        var roomCode = matchFound.GetProperty("roomCode").GetString()!;

        // Connect p1 to GameHub to finish the ranked match via a valid BUILD -> 3rd fortress victory
        await using var g1 = BuildGameHub(t1);
        var summaryEvents = new ConcurrentQueue<JsonElement>();
        g1.On<JsonElement>("MatchSummaryReady", s => summaryEvents.Enqueue(s));
        await g1.StartAsync();
        await g1.InvokeAsync<JsonElement>("JoinRoom", roomCode, "پهلوان اول", "kaveh");

        var rooms = _factory.Services.GetRequiredService<RoomManager>();
        var room = rooms.GetRoom(roomCode)!;
        await room.Gate.WaitAsync();
        try
        {
            var state = room.State!;
            state.Cycle = 5;
            state.CurrentPlayerIndex = 0;
            state.Phase = "post_action";
            state.Players[0].Money = 9000;
            state.Players[0].FarrahBadges = 2;
            state.Players[1].Money = 1200;
            state.Players[2].Money = 800;
            state.Players[3].Money = 200;
            state.Properties[1].OwnerId = "p1";
            state.Properties[1].Level = 4;
            state.Properties[3].OwnerId = "p1";
            state.Properties[3].Level = 4;
        }
        finally
        {
            room.Gate.Release();
        }

        // Trigger 3rd Farrah badge victory via GameHub.SendIntent
        await g1.InvokeAsync("SendIntent", roomCode, new { type = "BUILD", tileId = 1 });
        await WaitForEventAsync(summaryEvents, _ => true);

        // Verify GET /api/league/me for winner (u1) and 4th place (u4)
        using var client1 = CreateAuthClient(t1);
        var league1Resp = await client1.GetAsync("/api/league/me");
        Assert.Equal(HttpStatusCode.OK, league1Resp.StatusCode);
        var league1 = await league1Resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.True(league1.GetProperty("mmr").GetInt32() > 1000);
        Assert.Equal(1, league1.GetProperty("wins").GetInt32());
        Assert.Equal(1, league1.GetProperty("matchesPlayed").GetInt32());
        Assert.Equal(1, league1.GetProperty("rank").GetInt32());
        Assert.False(string.IsNullOrWhiteSpace(league1.GetProperty("tierNameFa").GetString()));

        using var client4 = CreateAuthClient(t4);
        var league4 = await (await client4.GetAsync("/api/league/me")).Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.True(league4.GetProperty("mmr").GetInt32() < 1000);
        Assert.Equal(0, league4.GetProperty("wins").GetInt32());
        Assert.Equal(1, league4.GetProperty("matchesPlayed").GetInt32());

        // Verify GET /api/leaderboard returns ordered standings with winner #1
        var lbResp = await client1.GetAsync("/api/leaderboard?limit=10");
        Assert.Equal(HttpStatusCode.OK, lbResp.StatusCode);
        var lb = await lbResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var entries = lb.GetProperty("entries").EnumerateArray().ToList();
        Assert.True(entries.Count >= 4);
        Assert.Equal(u1, entries[0].GetProperty("userId").GetString());
        Assert.Equal(1, entries[0].GetProperty("rank").GetInt32());
        Assert.True(entries[0].GetProperty("mmr").GetInt32() >= entries[1].GetProperty("mmr").GetInt32());
    }

    [Fact]
    public async Task RankedLeaverPenalty_Escalates5m_15m_60m_DeductsLp_AndBlocksQueue()
    {
        var (u1, t1) = await LoginGuestAsync("ترک‌کننده");
        var (_, t2) = await LoginGuestAsync("حریف ۲");
        var (_, t3) = await LoginGuestAsync("حریف ۳");
        var (_, t4) = await LoginGuestAsync("حریف ۴");

        await using var p1 = BuildPresenceHub(t1);
        await using var p2 = BuildPresenceHub(t2);
        await using var p3 = BuildPresenceHub(t3);
        await using var p4 = BuildPresenceHub(t4);
        await using var g1 = BuildGameHub(t1);

        var found1 = new ConcurrentQueue<JsonElement>();
        p1.On<JsonElement>("MatchFound", e => found1.Enqueue(e));

        await p1.StartAsync();
        await p2.StartAsync();
        await p3.StartAsync();
        await p4.StartAsync();
        await g1.StartAsync();

        var expectedBanMinutes = new[] { 5, 15, 60 };
        var prevMmr = 1000;

        for (var strike = 1; strike <= 3; strike++)
        {
            while (found1.TryDequeue(out _)) { }

            await p1.InvokeAsync("JoinRankedQueue", "rakhsh", (string?)null);
            await p2.InvokeAsync("JoinRankedQueue", "gorz", (string?)null);
            await p3.InvokeAsync("JoinRankedQueue", "jam", (string?)null);
            await p4.InvokeAsync("JoinRankedQueue", "taj", (string?)null);

            var match = await WaitForEventAsync(found1, _ => true);
            var roomCode = match.GetProperty("roomCode").GetString()!;

            // Join GameHub and leave before Cycle 4
            await g1.InvokeAsync<JsonElement>("JoinRoom", roomCode, "ترک‌کننده", "rakhsh");
            await g1.InvokeAsync("LeaveRoom", roomCode);

            using var client1 = CreateAuthClient(t1);
            var league = await (await client1.GetAsync("/api/league/me")).Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
            Assert.Equal(strike, league.GetProperty("leaverStrikes").GetInt32());
            var newMmr = league.GetProperty("mmr").GetInt32();
            Assert.True(newMmr < prevMmr, $"Expected MMR to drop on strike {strike} (was {prevMmr}, now {newMmr})");
            prevMmr = newMmr;

            var banSeconds = league.GetProperty("queueBanRemainingSeconds").GetInt32();
            Assert.InRange(banSeconds, expectedBanMinutes[strike - 1] * 60 - 10, expectedBanMinutes[strike - 1] * 60 + 5);

            // Attempting to queue while banned must be rejected
            await Assert.ThrowsAsync<HubException>(() => p1.InvokeAsync("JoinRankedQueue", "rakhsh", (string?)null));

            // Advance FakeTime past the ban duration for next strike test
            _factory.FakeTime.Advance(TimeSpan.FromMinutes(expectedBanMinutes[strike - 1] + 1));
        }
    }
}
