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

public sealed class RoyalChestsIntegrationTests : IAsyncLifetime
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

    private async Task<(HttpClient Client, string UserId, string AccessToken)> CreateAuthenticatedClientAsync(string displayName = "پهلوانِ گنج‌نامه")
    {
        var client = _factory.CreateClient();
        var deviceId = $"chest-dev-{Guid.NewGuid():N}";
        var loginResp = await client.PostAsJsonAsync("/api/auth/guest", new { deviceId, displayName });
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);

        var login = await loginResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var userId = login.GetProperty("userId").GetString()!;
        var token = login.GetProperty("accessToken").GetString()!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return (client, userId, token);
    }

    [Fact]
    public async Task FreeTimedChest_RechargesEvery6Hours_CapsAt2Charges_AndConvertsDuplicateCosmeticToTreasuryGold()
    {
        using var anonClient = _factory.CreateClient();
        var unauthResp = await anonClient.GetAsync("/api/chests");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthResp.StatusCode);

        var (client, _, _) = await CreateAuthenticatedClientAsync();
        using var _ = client;

        // 1. Initial state: 1 free charge ready, max 2, recharging every 6h, 0 victory chests (max 4 slots)
        var initialResp = await client.GetAsync("/api/chests");
        Assert.Equal(HttpStatusCode.OK, initialResp.StatusCode);
        var initial = await initialResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var freeChest = initial.GetProperty("freeChest");
        Assert.Equal(1, freeChest.GetProperty("charges").GetInt32());
        Assert.Equal(2, freeChest.GetProperty("maxCharges").GetInt32());
        Assert.Equal(6, freeChest.GetProperty("rechargeHours").GetInt32());
        Assert.Equal(JsonValueKind.String, freeChest.GetProperty("nextChargeAtUtc").ValueKind);
        Assert.Equal(4, initial.GetProperty("maxVictorySlots").GetInt32());
        Assert.Empty(initial.GetProperty("victoryChests").EnumerateArray());

        // 2. Advance 6 hours -> recharges to 2 (cap), nextChargeAtUtc becomes null
        _factory.FakeTime.Advance(TimeSpan.FromHours(6));
        var after6h = await client.GetFromJsonAsync<JsonElement>("/api/chests", JsonOpts);
        Assert.Equal(2, after6h.GetProperty("freeChest").GetProperty("charges").GetInt32());
        Assert.Equal(JsonValueKind.Null, after6h.GetProperty("freeChest").GetProperty("nextChargeAtUtc").ValueKind);

        // 3. Advance another 12 hours -> remains capped at 2 charges
        _factory.FakeTime.Advance(TimeSpan.FromHours(12));
        var after18h = await client.GetFromJsonAsync<JsonElement>("/api/chests", JsonOpts);
        Assert.Equal(2, after18h.GetProperty("freeChest").GetProperty("charges").GetInt32());

        // 4. Open both stacked charges
        var open1Resp = await client.PostAsync("/api/chests/free/open", null);
        Assert.Equal(HttpStatusCode.OK, open1Resp.StatusCode);
        var open1 = await open1Resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("free", open1.GetProperty("tier").GetString());
        Assert.True(open1.GetProperty("treasuryGoldAwarded").GetInt32() > 0);
        Assert.False(open1.GetProperty("cosmetic").GetProperty("isDuplicate").GetBoolean());
        Assert.Equal(0, open1.GetProperty("cosmetic").GetProperty("duplicateGoldAwarded").GetInt32());

        var open2Resp = await client.PostAsync("/api/chests/free/open", null);
        Assert.Equal(HttpStatusCode.OK, open2Resp.StatusCode);

        // 5. Third open with 0 charges must be rejected
        var emptyOpenResp = await client.PostAsync("/api/chests/free/open", null);
        Assert.Equal(HttpStatusCode.Conflict, emptyOpenResp.StatusCode);
        var emptyErr = await emptyOpenResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("chest_not_ready", emptyErr.GetProperty("code").GetString());

        // 6. Open 3 more free chests (advancing 6h each time) to exhaust the 4-item free pool and trigger duplicate protection
        JsonElement? duplicateOpen = null;
        for (var i = 0; i < 3; i++)
        {
            _factory.FakeTime.Advance(TimeSpan.FromHours(6));
            var resp = await client.PostAsync("/api/chests/free/open", null);
            Assert.Equal(HttpStatusCode.OK, resp.StatusCode);
            var payload = await resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
            if (payload.GetProperty("cosmetic").GetProperty("isDuplicate").GetBoolean())
            {
                duplicateOpen = payload;
                break;
            }
        }

        Assert.NotNull(duplicateOpen);
        var dupCosmetic = duplicateOpen.Value.GetProperty("cosmetic");
        Assert.True(dupCosmetic.GetProperty("isDuplicate").GetBoolean());
        var dupGold = dupCosmetic.GetProperty("duplicateGoldAwarded").GetInt32();
        Assert.True(dupGold > 0);
        Assert.Equal(
            duplicateOpen.Value.GetProperty("treasuryGoldAwarded").GetInt32() + dupGold,
            duplicateOpen.Value.GetProperty("totalTreasuryGoldAwarded").GetInt32());

        // 7. Wallet ledger records the duplicate conversion credit
        var ledger = await client.GetFromJsonAsync<JsonElement>("/api/wallet/transactions?limit=50", JsonOpts);
        var txs = ledger.GetProperty("transactions").EnumerateArray().ToList();
        Assert.Contains(txs, t =>
            t.GetProperty("reason").GetString() == "chest_duplicate_cosmetic" &&
            t.GetProperty("currency").GetString() == "treasury_gold" &&
            t.GetProperty("amount").GetInt32() == dupGold);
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

    private async Task RunPublicMatchWherePlayer2WinsAsync(string tokenA, string tokenB, int targetCycle)
    {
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

        // Set cycle on active room state to test Cycle < 4 vs Cycle >= 4 settlement hook cleanly
        var rooms = _factory.Services.GetRequiredService<RoomManager>();
        var room = rooms.GetRoom(roomCode)!;
        await room.Gate.WaitAsync();
        try
        {
            room.State!.Cycle = targetCycle;
        }
        finally
        {
            room.Gate.Release();
        }

        // Drain p1 via pact break penalties and declare bankruptcy so p2 wins
        for (var i = 0; i < 16; i++)
        {
            await connA.InvokeAsync("SendIntent", roomCode, new { type = "FORM_PACT", partnerId = "p2" });
            await connA.InvokeAsync("SendIntent", roomCode, new { type = "BREAK_PACT", partnerId = "p2" });
        }
        await connA.InvokeAsync("SendIntent", roomCode, new { type = "DECLARE_BANKRUPTCY" });

        await WaitForEventAsync(summaryEvents, e => e.GetProperty("roomCode").GetString() == roomCode);
    }

    [Fact]
    public async Task VictoryChests_RequireCycle4_CapAt4Slots_AllowOneActiveTimer_RejectEarlyOpen_AndOpenAfterFakeTime()
    {
        var (clientA, _, tokenA) = await CreateAuthenticatedClientAsync("رستم");
        var (clientB, _, tokenB) = await CreateAuthenticatedClientAsync("سهراب");
        using var _a = clientA;
        using var _b = clientB;

        // 1. Victory at Cycle 3 (< 4) must NOT grant a victory chest (anti-farming)
        await RunPublicMatchWherePlayer2WinsAsync(tokenA, tokenB, targetCycle: 3);
        var afterShortMatch = await clientB.GetFromJsonAsync<JsonElement>("/api/chests", JsonOpts);
        Assert.Empty(afterShortMatch.GetProperty("victoryChests").EnumerateArray());

        // 2. Four valid victories at Cycle >= 4 fill all 4 slots (Bronze 3h, Silver 6h, Bronze 3h, Gold 12h)
        for (var i = 0; i < 4; i++)
        {
            await RunPublicMatchWherePlayer2WinsAsync(tokenA, tokenB, targetCycle: 4);
        }

        // 5th victory while all 4 slots are full does not exceed 4 slots
        await RunPublicMatchWherePlayer2WinsAsync(tokenA, tokenB, targetCycle: 5);

        var overview = await clientB.GetFromJsonAsync<JsonElement>("/api/chests", JsonOpts);
        var chests = overview.GetProperty("victoryChests").EnumerateArray().ToList();
        Assert.Equal(4, chests.Count);
        Assert.Equal("bronze", chests[0].GetProperty("tier").GetString());
        Assert.Equal(3 * 3600, chests[0].GetProperty("unlockDurationSeconds").GetInt32());
        Assert.Equal("silver", chests[1].GetProperty("tier").GetString());
        Assert.Equal(6 * 3600, chests[1].GetProperty("unlockDurationSeconds").GetInt32());
        Assert.Equal("bronze", chests[2].GetProperty("tier").GetString());
        Assert.Equal("gold", chests[3].GetProperty("tier").GetString());
        Assert.Equal(12 * 3600, chests[3].GetProperty("unlockDurationSeconds").GetInt32());

        var chest0Id = chests[0].GetProperty("id").GetString()!;
        var chest1Id = chests[1].GetProperty("id").GetString()!;

        // 3. Opening before starting must fail
        var unstartedOpen = await clientB.PostAsync($"/api/chests/{chest0Id}/open", null);
        Assert.Equal(HttpStatusCode.Conflict, unstartedOpen.StatusCode);
        var unstartedErr = await unstartedOpen.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("chest_not_started", unstartedErr.GetProperty("code").GetString());

        // 4. Start unlocking chest 0 (Bronze 3h)
        var start0Resp = await clientB.PostAsync($"/api/chests/{chest0Id}/start", null);
        Assert.Equal(HttpStatusCode.OK, start0Resp.StatusCode);
        var started0 = await start0Resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("unlocking", started0.GetProperty("status").GetString());
        Assert.Equal(15, started0.GetProperty("speedupGemCost").GetInt32());

        // 5. Starting a second chest concurrently must be rejected (max 1 active timer)
        var start1Resp = await clientB.PostAsync($"/api/chests/{chest1Id}/start", null);
        Assert.Equal(HttpStatusCode.Conflict, start1Resp.StatusCode);
        var concurrentErr = await start1Resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("another_chest_unlocking", concurrentErr.GetProperty("code").GetString());

        // 6. Advance FakeTime by 2h 59m -> opening must still be rejected
        _factory.FakeTime.Advance(TimeSpan.FromHours(2) + TimeSpan.FromMinutes(59));
        var earlyOpenResp = await clientB.PostAsync($"/api/chests/{chest0Id}/open", null);
        Assert.Equal(HttpStatusCode.Conflict, earlyOpenResp.StatusCode);
        var earlyErr = await earlyOpenResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("chest_not_ready", earlyErr.GetProperty("code").GetString());

        // 7. Advance FakeTime by 2 more minutes (total 3h 01m) -> open succeeds, frees slot 0
        _factory.FakeTime.Advance(TimeSpan.FromMinutes(2));
        var open0Resp = await clientB.PostAsync($"/api/chests/{chest0Id}/open", null);
        Assert.Equal(HttpStatusCode.OK, open0Resp.StatusCode);
        var open0 = await open0Resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("bronze", open0.GetProperty("tier").GetString());
        Assert.Equal(120, open0.GetProperty("treasuryGoldAwarded").GetInt32());
        Assert.Equal(120, open0.GetProperty("wallet").GetProperty("treasuryGold").GetInt32());
        Assert.Equal(3, open0.GetProperty("overview").GetProperty("victoryChests").GetArrayLength());

        // 8. Now starting chest 1 (Silver 6h) succeeds
        var start1AfterResp = await clientB.PostAsync($"/api/chests/{chest1Id}/start", null);
        Assert.Equal(HttpStatusCode.OK, start1AfterResp.StatusCode);
        var started1 = await start1AfterResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("unlocking", started1.GetProperty("status").GetString());
        Assert.Equal(30, started1.GetProperty("speedupGemCost").GetInt32());
    }

    [Fact]
    public async Task VictoryChest_SpeedupWithFarrahGems_DebitsWalletLedger_AndAllowsImmediateOpen()
    {
        var (clientA, _, tokenA) = await CreateAuthenticatedClientAsync("رستم");
        var (clientB, _, tokenB) = await CreateAuthenticatedClientAsync("سهراب");
        using var _a = clientA;
        using var _b = clientB;

        // Grant Bronze victory chest via valid Cycle 4 match
        await RunPublicMatchWherePlayer2WinsAsync(tokenA, tokenB, targetCycle: 4);
        var overview = await clientB.GetFromJsonAsync<JsonElement>("/api/chests", JsonOpts);
        var chestId = overview.GetProperty("victoryChests")[0].GetProperty("id").GetString()!;

        // Start unlock timer
        var startResp = await clientB.PostAsync($"/api/chests/{chestId}/start", null);
        Assert.Equal(HttpStatusCode.OK, startResp.StatusCode);

        // Speedup without گوهرِ فَرّه must fail with 422 insufficient_balance
        var noGemsResp = await clientB.PostAsync($"/api/chests/{chestId}/speedup", null);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, noGemsResp.StatusCode);
        var noGemsErr = await noGemsResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("insufficient_balance", noGemsErr.GetProperty("code").GetString());

        // Credit 50 گوهرِ فَرّه
        var creditResp = await clientB.PostAsJsonAsync("/api/wallet/credit", new
        {
            currency = "farrah_gems",
            amount = 50,
            idempotencyKey = $"seed-gems-{Guid.NewGuid():N}",
            reason = "test_seed"
        });
        Assert.Equal(HttpStatusCode.OK, creditResp.StatusCode);

        // Speedup succeeds, debits 15 gems (50 -> 35), marks chest ready immediately
        var speedupResp = await clientB.PostAsync($"/api/chests/{chestId}/speedup", null);
        Assert.Equal(HttpStatusCode.OK, speedupResp.StatusCode);
        var speedup = await speedupResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(15, speedup.GetProperty("gemsSpent").GetInt32());
        Assert.Equal(35, speedup.GetProperty("wallet").GetProperty("farrahGems").GetInt32());
        Assert.Equal("ready", speedup.GetProperty("chest").GetProperty("status").GetString());
        Assert.True(speedup.GetProperty("chest").GetProperty("speedupUsed").GetBoolean());

        // Chest opens immediately without advancing FakeTime
        var openResp = await clientB.PostAsync($"/api/chests/{chestId}/open", null);
        Assert.Equal(HttpStatusCode.OK, openResp.StatusCode);

        // Verify immutable ledger contains chest_speedup debit
        var ledger = await clientB.GetFromJsonAsync<JsonElement>("/api/wallet/transactions?limit=20&currency=farrah_gems", JsonOpts);
        var gemTxs = ledger.GetProperty("transactions").EnumerateArray().ToList();
        Assert.Contains(gemTxs, t =>
            t.GetProperty("reason").GetString() == "chest_speedup" &&
            t.GetProperty("direction").GetString() == "debit" &&
            t.GetProperty("amount").GetInt32() == 15);
    }
}
