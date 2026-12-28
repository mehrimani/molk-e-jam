using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Tests;

public sealed class CampaignIntegrationTests : IAsyncLifetime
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
    public async Task GetCampaign_NewPlayer_ReturnsSevenChaptersWithOnlyChapterOneUnlocked()
    {
        var login = await LoginGuestAsync("رستم");
        using var client = login.Client;

        var resp = await client.GetAsync("/api/campaign");
        Assert.Equal(HttpStatusCode.OK, resp.StatusCode);

        var overview = await resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(1, overview.GetProperty("currentChapter").GetInt32());
        Assert.Equal(0, overview.GetProperty("completedCount").GetInt32());
        Assert.Equal(7, overview.GetProperty("totalChapters").GetInt32());

        var chapters = overview.GetProperty("chapters").EnumerateArray().ToList();
        Assert.Equal(7, chapters.Count);
        Assert.Equal("unlocked", chapters[0].GetProperty("status").GetString());
        Assert.False(chapters[0].GetProperty("completed").GetBoolean());
        Assert.False(chapters[0].GetProperty("rewardClaimed").GetBoolean());

        for (var i = 1; i < 7; i++)
        {
            Assert.Equal(i + 1, chapters[i].GetProperty("chapter").GetInt32());
            Assert.Equal("locked", chapters[i].GetProperty("status").GetString());
        }
    }

    [Fact]
    public async Task StartCampaign_RejectsLockedAndInvalidChapters()
    {
        var login = await LoginGuestAsync("سهراب");
        using var client = login.Client;

        var lockedResp = await client.PostAsJsonAsync("/api/campaign/2/start", new { tokenId = "rakhsh" });
        Assert.Equal(HttpStatusCode.Forbidden, lockedResp.StatusCode);

        var zeroResp = await client.PostAsJsonAsync("/api/campaign/0/start", new { tokenId = "rakhsh" });
        Assert.Equal(HttpStatusCode.BadRequest, zeroResp.StatusCode);

        var eightResp = await client.PostAsJsonAsync("/api/campaign/8/start", new { tokenId = "rakhsh" });
        Assert.Equal(HttpStatusCode.BadRequest, eightResp.StatusCode);
    }

    [Fact]
    public async Task LosingCampaignChapter_DoesNotUnlockNextChapterOrGrantReward()
    {
        var login = await LoginGuestAsync("زال");
        using var client = login.Client;

        var startResp = await client.PostAsJsonAsync("/api/campaign/1/start", new { tokenId = "rakhsh" });
        Assert.Equal(HttpStatusCode.OK, startResp.StatusCode);
        var started = await startResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var roomCode = started.GetProperty("roomCode").GetString()!;

        await using var conn = BuildHub(login.Token);
        var summaries = new ConcurrentQueue<JsonElement>();
        conn.On<JsonElement>("MatchSummaryReady", evt => summaries.Enqueue(evt));
        await conn.StartAsync();

        var joined = await conn.InvokeAsync<JsonElement>("JoinRoom", roomCode, "زال", "rakhsh");
        Assert.True(joined.GetProperty("reconnected").GetBoolean());

        // Drain human's 1600 gold via 17x FORM_PACT + BREAK_PACT -> debt -> DECLARE_BANKRUPTCY so bot wins
        for (var i = 0; i < 17; i++)
        {
            await conn.InvokeAsync("SendIntent", roomCode, new { type = "FORM_PACT", partnerId = "p2" });
            await conn.InvokeAsync("SendIntent", roomCode, new { type = "BREAK_PACT", partnerId = "p2" });
        }
        await conn.InvokeAsync("SendIntent", roomCode, new { type = "DECLARE_BANKRUPTCY" });

        var summary = await WaitForEventAsync(summaries, s => s.GetProperty("roomCode").GetString() == roomCode);
        Assert.Equal("p2", summary.GetProperty("winnerPlayerId").GetString());

        var overview = await client.GetFromJsonAsync<JsonElement>("/api/campaign", JsonOpts);
        Assert.Equal(0, overview.GetProperty("completedCount").GetInt32());
        Assert.Equal(1, overview.GetProperty("currentChapter").GetInt32());
        Assert.Equal("locked", overview.GetProperty("chapters")[1].GetProperty("status").GetString());

        var wallet = await client.GetFromJsonAsync<JsonElement>("/api/wallet", JsonOpts);
        Assert.Equal(0, wallet.GetProperty("treasuryGold").GetInt32());

        var profile = await client.GetFromJsonAsync<JsonElement>("/api/profile/me", JsonOpts);
        Assert.Equal(0, profile.GetProperty("farrahXp").GetInt32());
    }

    [Fact]
    public async Task CompletingCampaignChapter_UnlocksNextChapter_GrantsOneTimeReward_AndReplayDoesNotReGrant()
    {
        var login = await LoginGuestAsync("رستمِ دستان");
        using var client = login.Client;

        // 1) Start Chapter 1
        var startResp = await client.PostAsJsonAsync("/api/campaign/1/start", new { tokenId = "rakhsh" });
        Assert.Equal(HttpStatusCode.OK, startResp.StatusCode);
        var started = await startResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var roomCode = started.GetProperty("roomCode").GetString()!;
        Assert.Equal(1, started.GetProperty("chapter").GetInt32());
        Assert.Equal(1, started.GetProperty("state").GetProperty("campaignChapter").GetInt32());
        Assert.False(started.GetProperty("state").GetProperty("players")[0].GetProperty("isAI").GetBoolean());
        Assert.True(started.GetProperty("state").GetProperty("players")[1].GetProperty("isAI").GetBoolean());

        await using var conn = BuildHub(login.Token);
        var summaries = new ConcurrentQueue<JsonElement>();
        conn.On<JsonElement>("MatchSummaryReady", evt => summaries.Enqueue(evt));
        await conn.StartAsync();

        await conn.InvokeAsync<JsonElement>("JoinRoom", roomCode, "رستمِ دستان", "rakhsh");

        // Trigger human victory cleanly via BUILD of 3rd Royal Fortress through SignalR SendIntent
        await DriveHumanVictoryAsync(conn, roomCode);
        var summary1 = await WaitForEventAsync(summaries, s => s.GetProperty("roomCode").GetString() == roomCode);
        Assert.Equal("p1", summary1.GetProperty("winnerPlayerId").GetString());

        // Verify Chapter 1 completed, Chapter 2 unlocked, one-time gold + XP credited
        var overviewAfterWin = await client.GetFromJsonAsync<JsonElement>("/api/campaign", JsonOpts);
        Assert.Equal(1, overviewAfterWin.GetProperty("completedCount").GetInt32());
        Assert.Equal(2, overviewAfterWin.GetProperty("currentChapter").GetInt32());
        var ch1 = overviewAfterWin.GetProperty("chapters")[0];
        var ch2 = overviewAfterWin.GetProperty("chapters")[1];
        Assert.Equal("completed", ch1.GetProperty("status").GetString());
        Assert.True(ch1.GetProperty("completed").GetBoolean());
        Assert.True(ch1.GetProperty("rewardClaimed").GetBoolean());
        Assert.Equal("unlocked", ch2.GetProperty("status").GetString());

        var expectedGold = ch1.GetProperty("rewardTreasuryGold").GetInt32();
        var expectedXp = ch1.GetProperty("rewardFarrahXp").GetInt32();
        Assert.True(expectedGold > 0);
        Assert.True(expectedXp > 0);

        var walletAfterWin = await client.GetFromJsonAsync<JsonElement>("/api/wallet", JsonOpts);
        Assert.Equal(expectedGold, walletAfterWin.GetProperty("treasuryGold").GetInt32());

        var ledgerAfterWin = await client.GetFromJsonAsync<JsonElement>("/api/wallet/transactions", JsonOpts);
        Assert.Equal(1, ledgerAfterWin.GetProperty("transactions").GetArrayLength());

        var profileAfterWin = await client.GetFromJsonAsync<JsonElement>("/api/profile/me", JsonOpts);
        Assert.Equal(expectedXp, profileAfterWin.GetProperty("farrahXp").GetInt32());

        // 2) Replay Chapter 1 and win again -> reward MUST NOT be re-granted
        var replayResp = await client.PostAsJsonAsync("/api/campaign/1/start", new { tokenId = "rakhsh" });
        Assert.Equal(HttpStatusCode.OK, replayResp.StatusCode);
        var replayed = await replayResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var replayRoomCode = replayed.GetProperty("roomCode").GetString()!;

        await conn.InvokeAsync<JsonElement>("JoinRoom", replayRoomCode, "رستمِ دستان", "rakhsh");
        await DriveHumanVictoryAsync(conn, replayRoomCode);
        var summaryReplay = await WaitForEventAsync(summaries, s => s.GetProperty("roomCode").GetString() == replayRoomCode);
        Assert.Equal("p1", summaryReplay.GetProperty("winnerPlayerId").GetString());

        var walletAfterReplay = await client.GetFromJsonAsync<JsonElement>("/api/wallet", JsonOpts);
        Assert.Equal(expectedGold, walletAfterReplay.GetProperty("treasuryGold").GetInt32());

        var ledgerAfterReplay = await client.GetFromJsonAsync<JsonElement>("/api/wallet/transactions", JsonOpts);
        Assert.Equal(1, ledgerAfterReplay.GetProperty("transactions").GetArrayLength());

        var profileAfterReplay = await client.GetFromJsonAsync<JsonElement>("/api/profile/me", JsonOpts);
        Assert.Equal(expectedXp, profileAfterReplay.GetProperty("farrahXp").GetInt32());

        // 3) Chapter 2 is now unlocked and launchable
        var ch2StartResp = await client.PostAsJsonAsync("/api/campaign/2/start", new { tokenId = "rakhsh" });
        Assert.Equal(HttpStatusCode.OK, ch2StartResp.StatusCode);
        var ch2Started = await ch2StartResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(2, ch2Started.GetProperty("chapter").GetInt32());
        Assert.Equal(2, ch2Started.GetProperty("state").GetProperty("campaignChapter").GetInt32());
    }

    private async Task DriveHumanVictoryAsync(HubConnection conn, string roomCode)
    {
        var rooms = _factory.Services.GetRequiredService<RoomManager>();
        var room = rooms.GetRoom(roomCode)!;
        await room.Gate.WaitAsync();
        try
        {
            var state = room.State!;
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
