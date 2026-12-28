using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using MolkEJam.Api.Services;
using MolkEJam.Engine;

namespace MolkEJam.Api.Tests;

public sealed class QuestsAndAchievementsIntegrationTests : IAsyncLifetime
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

    private async Task<(string UserId, string AccessToken, HttpClient Client)> CreateAuthedGuestAsync(string displayName)
    {
        var client = _factory.CreateClient();
        var resp = await client.PostAsJsonAsync("/api/auth/guest", new
        {
            deviceId = $"dev-{Guid.NewGuid():N}",
            displayName
        });
        resp.EnsureSuccessStatusCode();
        var payload = await resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var userId = payload.GetProperty("userId").GetString()!;
        var token = payload.GetProperty("accessToken").GetString()!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return (userId, token, client);
    }

    private HubConnection BuildHub(string jwt) => new HubConnectionBuilder()
        .WithUrl(new Uri(_factory.Server.BaseAddress, "/hubs/game"), options =>
        {
            options.Transports = HttpTransportType.LongPolling;
            options.HttpMessageHandlerFactory = _ => _factory.Server.CreateHandler();
            options.AccessTokenProvider = () => Task.FromResult<string?>(jwt);
        })
        .Build();

    private async Task SettleSyntheticMatchAsync(
        string mode,
        bool isPublic,
        int cycle,
        string winnerUserId,
        string winnerName,
        string loserUserId,
        string loserName,
        int winnerHaftKhan = 4,
        int winnerFarrahBadges = 2,
        int winnerOwnedTiles = 4,
        bool winnerFortressBuilt = true)
    {
        var settlement = _factory.Services.GetRequiredService<IMatchSettlementService>();
        var room = new GameRoom
        {
            MatchId = Guid.NewGuid(),
            RoomCode = $"T{Guid.NewGuid():N}"[..6].ToUpperInvariant(),
            HostName = winnerName,
            Mode = mode,
            IsPublic = isPublic,
            Started = true
        };
        room.Members.Add(new RoomMember
        {
            PlayerId = "p1",
            UserId = winnerUserId,
            Name = winnerName,
            TokenId = "rakhsh"
        });
        room.Members.Add(new RoomMember
        {
            PlayerId = "p2",
            UserId = loserUserId,
            Name = loserName,
            TokenId = "gorz"
        });

        var state = GameEngine.CreateGame(
            [
                new PlayerSetupInput("p1", winnerName, "rakhsh", false),
                new PlayerSetupInput("p2", loserName, "gorz", false)
            ],
            mode == "campaign" ? "advanced" : mode);

        state.Cycle = cycle;
        state.Phase = "game_over";
        state.Players[0].HaftKhan = winnerHaftKhan;
        state.Players[0].FarrahBadges = winnerFarrahBadges;
        state.Players[0].LapCount = Math.Max(1, cycle);
        state.Players[0].FirstFortressBuilt = winnerFortressBuilt;
        state.Players[0].Money = 2400;
        state.Players[1].Bankrupt = true;
        state.Players[1].Money = 0;

        var propertyTileIds = GameDataLoader.Tiles.Where(t => t.Type == "property").Select(t => t.Id).Take(winnerOwnedTiles).ToList();
        for (var i = 0; i < propertyTileIds.Count; i++)
        {
            var prop = state.Properties[propertyTileIds[i]];
            prop.OwnerId = "p1";
            prop.Level = i == 0 && winnerFortressBuilt ? 5 : 2;
        }

        state.Winner = new WinnerState
        {
            PlayerId = "p1",
            Reason = "آخرین پهلوانِ پابرجا",
            Standings = []
        };
        room.State = state;

        var summary = await settlement.SettleIfGameOverAsync(room);
        Assert.NotNull(summary);
    }

    [Fact]
    public async Task DailyQuests_AssignsThreeDifficultiesPerTehranDay_SupportsOneFreeReroll_AndResetsAtTehranMidnight()
    {
        var (_, _, client) = await CreateAuthedGuestAsync("رستم");
        using var _ = client;

        var resp = await client.GetAsync("/api/quests");
        Assert.Equal(HttpStatusCode.OK, resp.StatusCode);

        var payload = await resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var tehranDate = payload.GetProperty("tehranDate").GetString()!;
        Assert.False(string.IsNullOrWhiteSpace(tehranDate));
        Assert.Equal(1, payload.GetProperty("rerollsRemaining").GetInt32());
        var secondsUntilReset = payload.GetProperty("secondsUntilReset").GetInt32();
        Assert.InRange(secondsUntilReset, 1, 86400);

        var quests = payload.GetProperty("quests").EnumerateArray().ToList();
        Assert.Equal(3, quests.Count);
        var difficulties = quests.Select(q => q.GetProperty("difficulty").GetString()).ToList();
        Assert.Contains("easy", difficulties);
        Assert.Contains("medium", difficulties);
        Assert.Contains("epic", difficulties);

        var easyQuest = quests.First(q => q.GetProperty("difficulty").GetString() == "easy");
        var easyId = easyQuest.GetProperty("id").GetString()!;
        var originalDefId = easyQuest.GetProperty("questDefinitionId").GetString()!;

        // 1st reroll succeeds and replaces with a different easy quest
        var rerollResp = await client.PostAsync($"/api/quests/{easyId}/reroll", null);
        Assert.Equal(HttpStatusCode.OK, rerollResp.StatusCode);
        var afterReroll = await rerollResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(0, afterReroll.GetProperty("rerollsRemaining").GetInt32());

        var newEasy = afterReroll.GetProperty("quests").EnumerateArray()
            .First(q => q.GetProperty("difficulty").GetString() == "easy");
        Assert.NotEqual(originalDefId, newEasy.GetProperty("questDefinitionId").GetString());

        // 2nd reroll on same Tehran day is rejected
        var secondEasyId = newEasy.GetProperty("id").GetString()!;
        var secondRerollResp = await client.PostAsync($"/api/quests/{secondEasyId}/reroll", null);
        Assert.Equal(HttpStatusCode.Conflict, secondRerollResp.StatusCode);

        // Advance FakeTime past Asia/Tehran midnight -> fresh day, 3 quests, 1 free reroll again
        _factory.FakeTime.Advance(TimeSpan.FromSeconds(secondsUntilReset + 10));

        var nextDayResp = await client.GetAsync("/api/quests");
        Assert.Equal(HttpStatusCode.OK, nextDayResp.StatusCode);
        var nextDay = await nextDayResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.NotEqual(tehranDate, nextDay.GetProperty("tehranDate").GetString());
        Assert.Equal(1, nextDay.GetProperty("rerollsRemaining").GetInt32());
        Assert.Equal(3, nextDay.GetProperty("quests").GetArrayLength());
    }

    [Fact]
    public async Task AntiFarming_PrivateRoomAndEarlyCycleMatch_DoNotAdvanceQuestsOrAchievements_WhileValidCycle4AndCampaignDo()
    {
        var (userA, tokenA, clientA) = await CreateAuthedGuestAsync("رستم");
        var (userB, tokenB, clientB) = await CreateAuthedGuestAsync("سهراب");
        var (userC, _, clientC) = await CreateAuthedGuestAsync("گردآفرید");
        using var _a = clientA;
        using var _b = clientB;
        using var _c = clientC;

        // Initialize daily quests for A and C
        var initA = await clientA.GetFromJsonAsync<JsonElement>("/api/quests", JsonOpts);
        Assert.Equal(3, initA.GetProperty("quests").GetArrayLength());
        var initC = await clientC.GetFromJsonAsync<JsonElement>("/api/quests", JsonOpts);
        Assert.Equal(3, initC.GetProperty("quests").GetArrayLength());

        // 1) Private friend room (isPublic = false), even at Cycle 6 -> MUST NOT advance quests or achievements
        await SettleSyntheticMatchAsync("advanced", isPublic: false, cycle: 6, userA, "رستم", userB, "سهراب");

        var questsAfterPrivate = await clientA.GetFromJsonAsync<JsonElement>("/api/quests", JsonOpts);
        Assert.All(questsAfterPrivate.GetProperty("quests").EnumerateArray(),
            q => Assert.Equal(0, q.GetProperty("progress").GetInt32()));
        var achAfterPrivate = await clientA.GetFromJsonAsync<JsonElement>("/api/achievements", JsonOpts);
        Assert.Equal(0, achAfterPrivate.GetProperty("unlockedCount").GetInt32());

        // 2) Public online match ending BEFORE Cycle 4 (real SignalR match ending at Cycle 1) -> MUST NOT advance
        await using (var connA = BuildHub(tokenA))
        await using (var connB = BuildHub(tokenB))
        {
            await connA.StartAsync();
            await connB.StartAsync();
            var created = await connA.InvokeAsync<JsonElement>("CreateRoom", "رستم", "rakhsh", "advanced", true);
            var roomCode = created.GetProperty("roomCode").GetString()!;
            await connB.InvokeAsync<JsonElement>("JoinRoom", roomCode, "سهراب", "gorz");
            await connA.InvokeAsync("StartMatch", roomCode, 0);

            for (var i = 0; i < 16; i++)
            {
                await connA.InvokeAsync("SendIntent", roomCode, new { type = "FORM_PACT", partnerId = "p2" });
                await connA.InvokeAsync("SendIntent", roomCode, new { type = "BREAK_PACT", partnerId = "p2" });
            }
            await connA.InvokeAsync("SendIntent", roomCode, new { type = "DECLARE_BANKRUPTCY" });
            await Task.Delay(100);
        }

        var questsAfterEarly = await clientB.GetFromJsonAsync<JsonElement>("/api/quests", JsonOpts);
        Assert.All(questsAfterEarly.GetProperty("quests").EnumerateArray(),
            q => Assert.Equal(0, q.GetProperty("progress").GetInt32()));
        var achAfterEarly = await clientB.GetFromJsonAsync<JsonElement>("/api/achievements", JsonOpts);
        Assert.Equal(0, achAfterEarly.GetProperty("unlockedCount").GetInt32());

        // 3) Valid public online match with Cycle >= 4 -> MUST advance quests and achievements
        await SettleSyntheticMatchAsync("advanced", isPublic: true, cycle: 4, userA, "رستم", userB, "سهراب");

        var questsAfterValid = await clientA.GetFromJsonAsync<JsonElement>("/api/quests", JsonOpts);
        Assert.Contains(questsAfterValid.GetProperty("quests").EnumerateArray(),
            q => q.GetProperty("progress").GetInt32() > 0);
        var achAfterValid = await clientA.GetFromJsonAsync<JsonElement>("/api/achievements", JsonOpts);
        Assert.True(achAfterValid.GetProperty("unlockedCount").GetInt32() > 0);

        // 4) Campaign match (mode = "campaign", even if isPublic = false and Cycle < 4) -> MUST advance
        await SettleSyntheticMatchAsync("campaign", isPublic: false, cycle: 2, userC, "گردآفرید", userB, "سهراب");

        var questsAfterCampaign = await clientC.GetFromJsonAsync<JsonElement>("/api/quests", JsonOpts);
        Assert.Contains(questsAfterCampaign.GetProperty("quests").EnumerateArray(),
            q => q.GetProperty("progress").GetInt32() > 0);
        var achAfterCampaign = await clientC.GetFromJsonAsync<JsonElement>("/api/achievements", JsonOpts);
        Assert.True(achAfterCampaign.GetProperty("unlockedCount").GetInt32() > 0);
    }

    [Fact]
    public async Task QuestAndAchievementClaims_AreIdempotent_CreditWalletLedger_AndUpdateFarrahXp()
    {
        var (userA, _, clientA) = await CreateAuthedGuestAsync("رستم");
        var (userB, _, clientB) = await CreateAuthedGuestAsync("سهراب");
        using var _a = clientA;
        using var _b = clientB;

        // Ensure quests exist, then settle several valid Cycle >= 4 matches so at least one quest completes
        await clientA.GetFromJsonAsync<JsonElement>("/api/quests", JsonOpts);
        for (var i = 0; i < 3; i++)
        {
            await SettleSyntheticMatchAsync("advanced", isPublic: true, cycle: 6, userA, "رستم", userB, "سهراب");
        }

        var walletBefore = await clientA.GetFromJsonAsync<JsonElement>("/api/wallet", JsonOpts);
        var profileBefore = await clientA.GetFromJsonAsync<JsonElement>("/api/profile/me", JsonOpts);
        var goldBefore = walletBefore.GetProperty("treasuryGold").GetInt32();
        var gemsBefore = walletBefore.GetProperty("farrahGems").GetInt32();
        var xpBefore = profileBefore.GetProperty("farrahXp").GetInt32();

        var questsPayload = await clientA.GetFromJsonAsync<JsonElement>("/api/quests", JsonOpts);
        var completedQuest = questsPayload.GetProperty("quests").EnumerateArray()
            .First(q => q.GetProperty("completed").GetBoolean());
        var questId = completedQuest.GetProperty("id").GetString()!;
        var questRewardGold = completedQuest.GetProperty("rewardGold").GetInt32();
        var questRewardXp = completedQuest.GetProperty("rewardFarrahXp").GetInt32();

        // First claim -> credits wallet and FarrahXp
        var claim1 = await clientA.PostAsync($"/api/quests/{questId}/claim", null);
        Assert.Equal(HttpStatusCode.OK, claim1.StatusCode);
        var claim1Body = await claim1.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.False(claim1Body.GetProperty("wasDuplicate").GetBoolean());
        Assert.Equal(goldBefore + questRewardGold, claim1Body.GetProperty("wallet").GetProperty("treasuryGold").GetInt32());
        Assert.Equal(xpBefore + questRewardXp, claim1Body.GetProperty("farrahXp").GetInt32());

        // Second claim -> idempotent duplicate, no double credit
        var claim2 = await clientA.PostAsync($"/api/quests/{questId}/claim", null);
        Assert.Equal(HttpStatusCode.OK, claim2.StatusCode);
        var claim2Body = await claim2.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.True(claim2Body.GetProperty("wasDuplicate").GetBoolean());
        Assert.Equal(goldBefore + questRewardGold, claim2Body.GetProperty("wallet").GetProperty("treasuryGold").GetInt32());
        Assert.Equal(xpBefore + questRewardXp, claim2Body.GetProperty("farrahXp").GetInt32());

        // Claim an unlocked achievement
        var achPayload = await clientA.GetFromJsonAsync<JsonElement>("/api/achievements", JsonOpts);
        var unlockedAch = achPayload.GetProperty("achievements").EnumerateArray()
            .First(a => a.GetProperty("unlocked").GetBoolean() && !a.GetProperty("claimed").GetBoolean());
        var achId = unlockedAch.GetProperty("id").GetString()!;
        var achRewardGold = unlockedAch.GetProperty("rewardGold").GetInt32();
        var achRewardGems = unlockedAch.GetProperty("rewardGems").GetInt32();
        var achRewardXp = unlockedAch.GetProperty("rewardFarrahXp").GetInt32();

        var achClaim1 = await clientA.PostAsync($"/api/achievements/{achId}/claim", null);
        Assert.Equal(HttpStatusCode.OK, achClaim1.StatusCode);
        var achClaim1Body = await achClaim1.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.False(achClaim1Body.GetProperty("wasDuplicate").GetBoolean());
        Assert.Equal(goldBefore + questRewardGold + achRewardGold, achClaim1Body.GetProperty("wallet").GetProperty("treasuryGold").GetInt32());
        Assert.Equal(gemsBefore + achRewardGems, achClaim1Body.GetProperty("wallet").GetProperty("farrahGems").GetInt32());
        Assert.Equal(xpBefore + questRewardXp + achRewardXp, achClaim1Body.GetProperty("farrahXp").GetInt32());

        // Repeat achievement claim -> idempotent duplicate
        var achClaim2 = await clientA.PostAsync($"/api/achievements/{achId}/claim", null);
        Assert.Equal(HttpStatusCode.OK, achClaim2.StatusCode);
        var achClaim2Body = await achClaim2.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.True(achClaim2Body.GetProperty("wasDuplicate").GetBoolean());
        Assert.Equal(gemsBefore + achRewardGems, achClaim2Body.GetProperty("wallet").GetProperty("farrahGems").GetInt32());
        Assert.Equal(xpBefore + questRewardXp + achRewardXp, achClaim2Body.GetProperty("farrahXp").GetInt32());

        // Verify immutable wallet ledger contains transactions without duplicates
        var ledger = await clientA.GetFromJsonAsync<JsonElement>("/api/wallet/transactions", JsonOpts);
        var txs = ledger.GetProperty("transactions").EnumerateArray().ToList();
        Assert.True(txs.Count >= 1);
        Assert.Equal(txs.Select(t => t.GetProperty("idempotencyKey").GetString()).Distinct().Count(), txs.Count);
    }

    [Fact]
    public async Task Achievements_CatalogHas140Entries_AndAllowsPinningUpToThreeUnlockedOnProfile()
    {
        var (userA, _, clientA) = await CreateAuthedGuestAsync("رستم");
        var (userB, _, clientB) = await CreateAuthedGuestAsync("سهراب");
        using var _a = clientA;
        using var _b = clientB;

        var initial = await clientA.GetFromJsonAsync<JsonElement>("/api/achievements", JsonOpts);
        Assert.Equal(140, initial.GetProperty("totalCount").GetInt32());
        var allItems = initial.GetProperty("achievements").EnumerateArray().ToList();
        Assert.Equal(140, allItems.Count);
        Assert.Equal(140, allItems.Select(a => a.GetProperty("id").GetString()).Distinct().Count());

        // Pinning a locked achievement must fail
        var firstLockedId = allItems[0].GetProperty("id").GetString()!;
        var lockedPinResp = await clientA.PutAsJsonAsync("/api/achievements/pin", new { achievementIds = new[] { firstLockedId } });
        Assert.True(lockedPinResp.StatusCode is HttpStatusCode.BadRequest or HttpStatusCode.Conflict);

        // Settle a valid Cycle >= 4 match to unlock multiple achievements (>= 3)
        await SettleSyntheticMatchAsync("advanced", isPublic: true, cycle: 6, userA, "رستم", userB, "سهراب");

        var afterMatch = await clientA.GetFromJsonAsync<JsonElement>("/api/achievements", JsonOpts);
        var unlockedIds = afterMatch.GetProperty("achievements").EnumerateArray()
            .Where(a => a.GetProperty("unlocked").GetBoolean())
            .Select(a => a.GetProperty("id").GetString()!)
            .ToList();
        Assert.True(unlockedIds.Count >= 4, $"Expected at least 4 unlocked achievements, got {unlockedIds.Count}");

        // Pinning 4 achievements must fail (max 3)
        var fourPinResp = await clientA.PutAsJsonAsync("/api/achievements/pin", new { achievementIds = unlockedIds.Take(4).ToArray() });
        Assert.Equal(HttpStatusCode.BadRequest, fourPinResp.StatusCode);

        // Pinning 3 unlocked achievements succeeds
        var topThree = unlockedIds.Take(3).ToArray();
        var pinResp = await clientA.PutAsJsonAsync("/api/achievements/pin", new { achievementIds = topThree });
        Assert.Equal(HttpStatusCode.OK, pinResp.StatusCode);
        var pinBody = await pinResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var pinnedReturned = pinBody.GetProperty("pinnedAchievementIds").EnumerateArray().Select(e => e.GetString()!).ToArray();
        Assert.Equal(topThree, pinnedReturned);

        // Profile and achievements endpoints both reflect the 3 pinned IDs
        var profile = await clientA.GetFromJsonAsync<JsonElement>("/api/profile/me", JsonOpts);
        var profilePinned = profile.GetProperty("pinnedAchievementIds").EnumerateArray().Select(e => e.GetString()!).ToArray();
        Assert.Equal(topThree, profilePinned);
    }
}
