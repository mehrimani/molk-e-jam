using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;

namespace MolkEJam.Api.Tests;

public sealed class RajazKhaniIntegrationTests : IAsyncLifetime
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
    public async Task GetRajaz_ReturnsMythologicalEmojisShahnamehVersesAndEmptyPins()
    {
        var login = await LoginGuestAsync("رستم");
        using var client = login.Client;

        var resp = await client.GetAsync("/api/rajaz");
        Assert.Equal(HttpStatusCode.OK, resp.StatusCode);

        var body = await resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var emojis = body.GetProperty("emojis").EnumerateArray().ToList();
        var verses = body.GetProperty("verses").EnumerateArray().ToList();
        var pinned = body.GetProperty("pinnedVerseIds").EnumerateArray().ToList();

        Assert.True(emojis.Count >= 16, $"Expected at least 16 mythological emojis, got {emojis.Count}");
        Assert.True(verses.Count >= 30, $"Expected at least 30 Shahnameh verses, got {verses.Count}");
        Assert.Equal(3, body.GetProperty("maxPins").GetInt32());
        Assert.Empty(pinned);

        var situations = verses.Select(v => v.GetProperty("situation").GetString()).ToHashSet();
        Assert.Contains("duel", situations);
        Assert.Contains("victory", situations);
        Assert.Contains("fortress", situations);
        Assert.Contains("escape", situations);
        Assert.Contains("greeting", situations);
        Assert.Contains("taunt", situations);
    }

    [Fact]
    public async Task PutRajazPins_SavesUpToThreeValidVersesAndPersistsAcrossRequests()
    {
        var login = await LoginGuestAsync("سهراب");
        using var client = login.Client;

        var pinIds = new[] { "rajaz_duel_01", "rajaz_victory_01", "rajaz_escape_01" };
        var putResp = await client.PutAsJsonAsync("/api/rajaz/pins", new { verseIds = pinIds });
        Assert.Equal(HttpStatusCode.OK, putResp.StatusCode);

        var putBody = await putResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var saved = putBody.GetProperty("pinnedVerseIds").EnumerateArray().Select(e => e.GetString()).ToList();
        Assert.Equal(pinIds, saved);

        var getResp = await client.GetAsync("/api/rajaz");
        Assert.Equal(HttpStatusCode.OK, getResp.StatusCode);
        var getBody = await getResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var persisted = getBody.GetProperty("pinnedVerseIds").EnumerateArray().Select(e => e.GetString()).ToList();
        Assert.Equal(pinIds, persisted);
    }

    [Fact]
    public async Task PutRajazPins_RejectsMoreThanThreeOrUnknownVerseIds()
    {
        var login = await LoginGuestAsync("گردآفرید");
        using var client = login.Client;

        var tooManyResp = await client.PutAsJsonAsync("/api/rajaz/pins", new
        {
            verseIds = new[] { "rajaz_duel_01", "rajaz_duel_02", "rajaz_victory_01", "rajaz_fortress_01" }
        });
        Assert.Equal(HttpStatusCode.BadRequest, tooManyResp.StatusCode);

        var unknownResp = await client.PutAsJsonAsync("/api/rajaz/pins", new
        {
            verseIds = new[] { "rajaz_duel_01", "custom_free_text_not_allowed" }
        });
        Assert.Equal(HttpStatusCode.BadRequest, unknownResp.StatusCode);
    }

    [Fact]
    public async Task SendRajaz_BroadcastsEmojiAndVerseToRoomMembersAndEnforcesAntiSpamCooldown()
    {
        var p1 = await LoginGuestAsync("رستم");
        var p2 = await LoginGuestAsync("کیخسرو");
        using var c1 = p1.Client;
        using var c2 = p2.Client;

        await using var hub1 = BuildHub(p1.Token);
        await using var hub2 = BuildHub(p2.Token);

        var p1Events = new ConcurrentQueue<JsonElement>();
        var p2Events = new ConcurrentQueue<JsonElement>();
        hub1.On<JsonElement>("RajazBroadcast", e => p1Events.Enqueue(e));
        hub2.On<JsonElement>("RajazBroadcast", e => p2Events.Enqueue(e));

        await hub1.StartAsync();
        await hub2.StartAsync();

        var created = await hub1.InvokeAsync<JsonElement>("CreateRoom", "رستم", "rakhsh", "advanced", true);
        var roomCode = created.GetProperty("roomCode").GetString()!;
        await hub2.InvokeAsync<JsonElement>("JoinRoom", roomCode, "کیخسرو", "jam");

        // Player 1 sends a mythological emoji
        await hub1.InvokeAsync<JsonElement>("SendRajaz", roomCode, "emoji", "emoji_rakhsh");

        var b1 = await WaitForEventAsync(p2Events, e => e.GetProperty("itemId").GetString() == "emoji_rakhsh");
        Assert.Equal("emoji", b1.GetProperty("kind").GetString());
        Assert.Equal("p1", b1.GetProperty("senderPlayerId").GetString());
        Assert.Equal(p1.UserId, b1.GetProperty("senderUserId").GetString());
        Assert.False(string.IsNullOrWhiteSpace(b1.GetProperty("symbol").GetString()));
        Assert.Contains("رخش", b1.GetProperty("displayText").GetString()!, StringComparison.Ordinal);

        // Player 1 immediately sends again -> rate limited (2s cooldown)
        await Assert.ThrowsAsync<HubException>(() =>
            hub1.InvokeAsync<JsonElement>("SendRajaz", roomCode, "verse", "rajaz_duel_01"));

        // Player 2 is NOT rate limited by Player 1
        await hub2.InvokeAsync<JsonElement>("SendRajaz", roomCode, "emoji", "emoji_jam");
        var b2 = await WaitForEventAsync(p1Events, e => e.GetProperty("itemId").GetString() == "emoji_jam");
        Assert.Equal("p2", b2.GetProperty("senderPlayerId").GetString());

        // Advance FakeTime past 2s cooldown -> Player 1 can now send a Shahnameh verse
        _factory.FakeTime.Advance(TimeSpan.FromSeconds(2.1));
        await hub1.InvokeAsync<JsonElement>("SendRajaz", roomCode, "verse", "rajaz_duel_01");

        var b3 = await WaitForEventAsync(p2Events, e => e.GetProperty("itemId").GetString() == "rajaz_duel_01");
        Assert.Equal("verse", b3.GetProperty("kind").GetString());
        Assert.Contains("نبرد", b3.GetProperty("displayText").GetString());
        Assert.False(string.IsNullOrWhiteSpace(b3.GetProperty("heroFa").GetString()));
    }

    [Fact]
    public async Task SendRajaz_RejectsUnknownIdsFreeTextAndNonMembers()
    {
        var p1 = await LoginGuestAsync("آرش");
        var outsider = await LoginGuestAsync("غریبه");
        using var c1 = p1.Client;
        using var c2 = outsider.Client;

        await using var hub1 = BuildHub(p1.Token);
        await using var hubOutsider = BuildHub(outsider.Token);

        var received = new ConcurrentQueue<JsonElement>();
        hub1.On<JsonElement>("RajazBroadcast", e => received.Enqueue(e));

        await hub1.StartAsync();
        await hubOutsider.StartAsync();

        var created = await hub1.InvokeAsync<JsonElement>("CreateRoom", "آرش", "arash", "advanced", true);
        var roomCode = created.GetProperty("roomCode").GetString()!;

        // Free-text chat attempt rejected
        var ex1 = await Assert.ThrowsAsync<HubException>(() =>
            hub1.InvokeAsync<JsonElement>("SendRajaz", roomCode, "verse", "سلام این چت آزاد است"));
        Assert.DoesNotContain("Method does not exist", ex1.Message, StringComparison.OrdinalIgnoreCase);

        // Unknown kind rejected
        var ex2 = await Assert.ThrowsAsync<HubException>(() =>
            hub1.InvokeAsync<JsonElement>("SendRajaz", roomCode, "text", "emoji_rakhsh"));
        Assert.DoesNotContain("Method does not exist", ex2.Message, StringComparison.OrdinalIgnoreCase);

        // Non-member rejected
        var ex3 = await Assert.ThrowsAsync<HubException>(() =>
            hubOutsider.InvokeAsync<JsonElement>("SendRajaz", roomCode, "emoji", "emoji_rakhsh"));
        Assert.DoesNotContain("Method does not exist", ex3.Message, StringComparison.OrdinalIgnoreCase);

        Assert.Empty(received);
    }
}
