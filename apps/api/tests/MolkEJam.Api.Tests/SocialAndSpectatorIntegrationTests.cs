using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Tests;

public sealed class SocialAndSpectatorIntegrationTests : IAsyncLifetime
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

    [Fact]
    public async Task Notifications_RestAndLivePresenceHub_DeliverAndMarkAllRead()
    {
        var (userId, token) = await LoginGuestAsync("رستم");
        using var client = CreateAuthClient(token);

        await using var presence = BuildPresenceHub(token);
        var received = new ConcurrentQueue<JsonElement>();
        presence.On<JsonElement>("NotificationReceived", e => received.Enqueue(e));
        await presence.StartAsync();

        // Trigger a system/season reward notification through INotificationService
        var notificationService = _factory.Services.GetRequiredService<INotificationService>();
        await notificationService.SendAsync(
            userId,
            "season_reward",
            "پاداش پایان فصل",
            "۵۰۰ زرِ خزانه و ۱۰۰ گوهرِ فَرّه به خزانه شما واریز شد.",
            JsonSerializer.Serialize(new { season = 1, treasuryGold = 500, farrahGems = 100 }));

        // Verify live delivery on PresenceHub
        var liveEvt = await WaitForEventAsync(received, e => e.GetProperty("notification").GetProperty("type").GetString() == "season_reward");
        Assert.Equal(1, liveEvt.GetProperty("unreadCount").GetInt32());
        Assert.Equal("پاداش پایان فصل", liveEvt.GetProperty("notification").GetProperty("title").GetString());

        // Trigger a second notification (chest ready)
        await notificationService.SendAsync(
            userId,
            "chest_ready",
            "صندوقِ گنج‌نامه آماده است",
            "صندوقِ زرین شما اکنون قابل گشودن است.");

        var liveEvt2 = await WaitForEventAsync(received, e => e.GetProperty("notification").GetProperty("type").GetString() == "chest_ready");
        Assert.Equal(2, liveEvt2.GetProperty("unreadCount").GetInt32());

        // GET /api/notifications returns both notifications and unreadCount == 2
        var listResp = await client.GetAsync("/api/notifications");
        Assert.Equal(HttpStatusCode.OK, listResp.StatusCode);
        var listPayload = await listResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(2, listPayload.GetProperty("unreadCount").GetInt32());
        Assert.Equal(2, listPayload.GetProperty("notifications").GetArrayLength());

        // POST /api/notifications/read-all marks all as read
        var readAllResp = await client.PostAsync("/api/notifications/read-all", null);
        Assert.Equal(HttpStatusCode.OK, readAllResp.StatusCode);
        var readAllPayload = await readAllResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(2, readAllPayload.GetProperty("markedCount").GetInt32());
        Assert.Equal(0, readAllPayload.GetProperty("unreadCount").GetInt32());

        // Verify GET /api/notifications now reports 0 unread
        var afterResp = await client.GetAsync("/api/notifications");
        var afterPayload = await afterResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(0, afterPayload.GetProperty("unreadCount").GetInt32());
    }

    [Fact]
    public async Task Friends_RequestByTag_Accept_LivePresence_AndMatchInvite()
    {
        var (u1, t1) = await LoginGuestAsync("رستم");
        var (u2, t2) = await LoginGuestAsync("سهراب");

        using var c1 = CreateAuthClient(t1);
        using var c2 = CreateAuthClient(t2);

        // Both players get unique playerTag on /api/profile/me
        var p1Resp = await c1.GetFromJsonAsync<JsonElement>("/api/profile/me", JsonOpts);
        var p2Resp = await c2.GetFromJsonAsync<JsonElement>("/api/profile/me", JsonOpts);
        var tag1 = p1Resp.GetProperty("playerTag").GetString();
        var tag2 = p2Resp.GetProperty("playerTag").GetString();
        Assert.False(string.IsNullOrWhiteSpace(tag1));
        Assert.False(string.IsNullOrWhiteSpace(tag2));
        Assert.NotEqual(tag1, tag2);

        await using var pres1 = BuildPresenceHub(t1);
        await using var pres2 = BuildPresenceHub(t2);

        var notif1 = new ConcurrentQueue<JsonElement>();
        var notif2 = new ConcurrentQueue<JsonElement>();
        var invites2 = new ConcurrentQueue<JsonElement>();
        var presenceChanges1 = new ConcurrentQueue<JsonElement>();

        pres1.On<JsonElement>("NotificationReceived", e => notif1.Enqueue(e));
        pres1.On<JsonElement>("FriendPresenceChanged", e => presenceChanges1.Enqueue(e));
        pres2.On<JsonElement>("NotificationReceived", e => notif2.Enqueue(e));
        pres2.On<JsonElement>("MatchInviteReceived", e => invites2.Enqueue(e));

        await pres1.StartAsync();
        await pres2.StartAsync();

        // Player 1 requests friendship using Player 2's unique tag
        var reqResp = await c1.PostAsJsonAsync("/api/friends/request", new { playerTag = tag2 });
        Assert.Equal(HttpStatusCode.OK, reqResp.StatusCode);
        var reqPayload = await reqResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var friendshipId = reqPayload.GetProperty("friendshipId").GetString()!;
        Assert.False(string.IsNullOrWhiteSpace(friendshipId));

        // Player 2 receives live friend_request notification
        var frNotif = await WaitForEventAsync(notif2, e => e.GetProperty("notification").GetProperty("type").GetString() == "friend_request");
        Assert.Contains("رستم", frNotif.GetProperty("notification").GetProperty("body").GetString()!);

        // Player 2 accepts the friend request
        var acceptResp = await c2.PostAsync($"/api/friends/{friendshipId}/accept", null);
        Assert.Equal(HttpStatusCode.OK, acceptResp.StatusCode);

        // Player 1 receives live friend_accepted notification
        var accNotif = await WaitForEventAsync(notif1, e => e.GetProperty("notification").GetProperty("type").GetString() == "friend_accepted");
        Assert.Contains("سهراب", accNotif.GetProperty("notification").GetProperty("body").GetString()!);

        // GET /api/friends shows Player 2 as "online"
        var friends1 = await c1.GetFromJsonAsync<JsonElement>("/api/friends", JsonOpts);
        Assert.Equal(tag1, friends1.GetProperty("myPlayerTag").GetString());
        var friendList = friends1.GetProperty("friends");
        Assert.Equal(1, friendList.GetArrayLength());
        Assert.Equal(u2, friendList[0].GetProperty("userId").GetString());
        Assert.Equal("online", friendList[0].GetProperty("presenceStatus").GetString());

        // Player 1 creates a room on GameHub -> Player 2 sees Player 1 as "in_match" with activeRoomCode
        await using var game1 = BuildGameHub(t1);
        await game1.StartAsync();
        var created = await game1.InvokeAsync<JsonElement>("CreateRoom", "رستم", "rakhsh", "advanced", true);
        var roomCode = created.GetProperty("roomCode").GetString()!;

        var friends2 = await c2.GetFromJsonAsync<JsonElement>("/api/friends", JsonOpts);
        var f1Entry = friends2.GetProperty("friends")[0];
        Assert.Equal("in_match", f1Entry.GetProperty("presenceStatus").GetString());
        Assert.Equal(roomCode, f1Entry.GetProperty("activeRoomCode").GetString());

        // Player 1 sends direct match invite to Player 2 via PresenceHub.SendMatchInvite
        await pres1.InvokeAsync("SendMatchInvite", u2, roomCode);

        var liveInvite = await WaitForEventAsync(invites2, e => e.GetProperty("roomCode").GetString() == roomCode);
        Assert.Equal(u1, liveInvite.GetProperty("senderUserId").GetString());
        Assert.Equal("رستم", liveInvite.GetProperty("senderDisplayName").GetString());

        var inviteNotif = await WaitForEventAsync(notif2, e => e.GetProperty("notification").GetProperty("type").GetString() == "match_invite");
        Assert.Contains(roomCode, inviteNotif.GetProperty("notification").GetProperty("payloadJson").GetString()!);

        // Player 2 disconnects from PresenceHub -> Player 1 sees Player 2 as "offline"
        await pres2.StopAsync();
        await WaitForEventAsync(presenceChanges1, e => e.GetProperty("userId").GetString() == u2 && e.GetProperty("status").GetString() == "offline");

        var friendsAfterDisconnect = await c1.GetFromJsonAsync<JsonElement>("/api/friends", JsonOpts);
        Assert.Equal("offline", friendsAfterDisconnect.GetProperty("friends")[0].GetProperty("presenceStatus").GetString());
    }

    [Fact]
    public async Task GameHub_JoinAsSpectator_RedactsPeekModalAndDelaysBroadcastBy5Seconds()
    {
        var (_, hostToken) = await LoginGuestAsync("کیخسرو");
        var (_, specToken) = await LoginGuestAsync("تماشاگر");

        await using var hostHub = BuildGameHub(hostToken);
        await using var specHub = BuildGameHub(specToken);

        var hostStates = new ConcurrentQueue<JsonElement>();
        var specStates = new ConcurrentQueue<JsonElement>();
        hostHub.On<JsonElement>("StateUpdated", s => hostStates.Enqueue(s));
        specHub.On<JsonElement>("StateUpdated", s => specStates.Enqueue(s));

        await hostHub.StartAsync();
        await specHub.StartAsync();

        // Host creates room with "jam" (جام جم) token and starts match with 1 bot
        var created = await hostHub.InvokeAsync<JsonElement>("CreateRoom", "کیخسرو", "jam", "advanced", true);
        var roomCode = created.GetProperty("roomCode").GetString()!;
        await hostHub.InvokeAsync("StartMatch", roomCode, 2);

        await WaitForEventAsync(hostStates, s => s.GetProperty("phase").GetString() == "pre_roll");

        // Spectator joins via JoinAsSpectator
        var joined = await specHub.InvokeAsync<JsonElement>("JoinAsSpectator", roomCode);
        Assert.Equal(roomCode, joined.GetProperty("roomCode").GetString());
        Assert.True(joined.GetProperty("isSpectator").GetBoolean());
        Assert.Equal(5, joined.GetProperty("delaySeconds").GetInt32());
        var initialSpecState = joined.GetProperty("state");
        Assert.Equal(JsonValueKind.Null, initialSpecState.GetProperty("peekModal").ValueKind);
        Assert.Equal(0, initialSpecState.GetProperty("chanceDeck").GetArrayLength());
        Assert.Equal(0, initialSpecState.GetProperty("chestDeck").GetArrayLength());

        // Spectator cannot send game intents
        await Assert.ThrowsAsync<HubException>(() =>
            specHub.InvokeAsync("SendIntent", roomCode, new { type = "START_ROLL" }));

        // Clear queues before triggering hidden PeekModal (جام جم)
        while (hostStates.TryDequeue(out _)) { }
        while (specStates.TryDequeue(out _)) { }

        // Host invokes PEEK_CARDS (جام جم special power)
        await hostHub.InvokeAsync("SendIntent", roomCode, new { type = "PEEK_CARDS", deckType = "chance" });

        // Host receives immediate StateUpdated with populated PeekModal (3 cards)
        var hostPeekState = await WaitForEventAsync(hostStates, s => s.GetProperty("peekModal").ValueKind == JsonValueKind.Object);
        Assert.Equal("chance", hostPeekState.GetProperty("peekModal").GetProperty("deckType").GetString());
        Assert.Equal(3, hostPeekState.GetProperty("peekModal").GetProperty("cards").GetArrayLength());

        // Spectator must NOT receive StateUpdated before 5s elapse
        _factory.FakeTime.Advance(TimeSpan.FromSeconds(4));
        await Task.Delay(100);
        Assert.Empty(specStates);

        // Advance remaining 1s (total 5s) -> spectator receives delayed state with PeekModal redacted!
        _factory.FakeTime.Advance(TimeSpan.FromSeconds(1));
        var specDelayedPeek = await WaitForEventAsync(specStates, _ => true);
        Assert.Equal(JsonValueKind.Null, specDelayedPeek.GetProperty("peekModal").ValueKind);
        Assert.Equal(0, specDelayedPeek.GetProperty("chanceDeck").GetArrayLength());
        Assert.Equal(0, specDelayedPeek.GetProperty("chestDeck").GetArrayLength());

        // Clear queues and verify next gameplay state (START_ROLL -> dice_decision) is also delayed by 5s
        while (specStates.TryDequeue(out _)) { }
        await hostHub.InvokeAsync("SendIntent", roomCode, new { type = "START_ROLL" });
        await WaitForEventAsync(hostStates, s => s.GetProperty("phase").GetString() == "dice_decision");

        await Task.Delay(100);
        Assert.Empty(specStates);

        _factory.FakeTime.Advance(TimeSpan.FromSeconds(5));
        var specDelayedRoll = await WaitForEventAsync(specStates, s => s.GetProperty("phase").GetString() == "dice_decision");
        Assert.Equal("dice_decision", specDelayedRoll.GetProperty("phase").GetString());
    }
}
