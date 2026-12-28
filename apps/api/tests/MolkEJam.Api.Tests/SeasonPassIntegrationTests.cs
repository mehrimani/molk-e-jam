using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using MolkEJam.Api.Data;
using MolkEJam.Api.Services;
using MolkEJam.Engine;

namespace MolkEJam.Api.Tests;

public sealed class SeasonPassIntegrationTests : IAsyncLifetime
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

    private async Task SettleSyntheticMatchAsync(
        string winnerUserId,
        string winnerName,
        string? secondUserId,
        string secondName,
        bool isPublic,
        int cyclesPlayed)
    {
        var state = GameEngine.CreateGame(
            [
                new PlayerSetupInput("p1", winnerName, "rakhsh", false),
                new PlayerSetupInput("p2", secondName, "jam", secondUserId is null)
            ],
            "advanced");

        state.Cycle = cyclesPlayed;
        state.Phase = "game_over";
        state.Players[0].Money = 420;
        state.Players[0].FarrahBadges = 3;
        state.Players[1].Money = 120;
        state.Winner = new WinnerState
        {
            PlayerId = "p1",
            Reason = "کسب ۳ نشان فَرّهٔ ایزدی"
        };

        var room = new GameRoom
        {
            RoomCode = $"SP{Guid.NewGuid():N}"[..8].ToUpperInvariant(),
            MatchId = Guid.NewGuid(),
            HostName = winnerName,
            Mode = "advanced",
            IsPublic = isPublic,
            Started = true,
            State = state
        };
        room.Members.Add(new RoomMember
        {
            PlayerId = "p1",
            UserId = winnerUserId,
            Name = winnerName,
            TokenId = "rakhsh"
        });
        if (!string.IsNullOrWhiteSpace(secondUserId))
        {
            room.Members.Add(new RoomMember
            {
                PlayerId = "p2",
                UserId = secondUserId,
                Name = secondName,
                TokenId = "jam"
            });
        }

        var settlement = _factory.Services.GetRequiredService<IMatchSettlementService>();
        var summary = await settlement.SettleIfGameOverAsync(room);
        Assert.NotNull(summary);
    }

    [Fact]
    public async Task GetCurrentSeason_ReturnsActive60DaySeason_With50Tiers_AndPlayerProgress()
    {
        var login = await LoginGuestAsync("رستمِ فصل");
        using var client = login.Client;

        var resp = await client.GetAsync("/api/season/current");
        Assert.Equal(HttpStatusCode.OK, resp.StatusCode);

        var body = await resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("season-7-simurgh", body.GetProperty("seasonId").GetString());
        Assert.Equal(7, body.GetProperty("seasonNumber").GetInt32());
        Assert.Equal("فصل هفتم", body.GetProperty("titleFa").GetString());
        Assert.Equal("سیمرغ و اختران", body.GetProperty("subtitleFa").GetString());
        Assert.Equal("فصل هفتم: سیمرغ و اختران", body.GetProperty("fullNameFa").GetString());

        var startsAt = body.GetProperty("startsAtUtc").GetDateTime();
        var endsAt = body.GetProperty("endsAtUtc").GetDateTime();
        Assert.Equal(TimeSpan.FromDays(60), endsAt - startsAt);
        Assert.True(body.GetProperty("remainingSeconds").GetInt64() > 0);

        Assert.Equal(50, body.GetProperty("totalTiers").GetInt32());
        Assert.Equal(1000, body.GetProperty("xpPerTier").GetInt32());
        Assert.Equal(50000, body.GetProperty("maxSeasonXp").GetInt32());
        Assert.Equal(0, body.GetProperty("seasonXp").GetInt32());
        Assert.Equal(0, body.GetProperty("currentTier").GetInt32());
        Assert.Equal(0, body.GetProperty("progressPercent").GetInt32());
        Assert.False(body.GetProperty("royalPassUnlocked").GetBoolean());
        Assert.True(body.GetProperty("royalPassGemCost").GetInt32() > 0);

        var tiers = body.GetProperty("tiers").EnumerateArray().ToList();
        Assert.Equal(50, tiers.Count);
        Assert.Equal(1, tiers[0].GetProperty("tier").GetInt32());
        Assert.Equal(1000, tiers[0].GetProperty("requiredXp").GetInt32());
        Assert.Equal(50, tiers[49].GetProperty("tier").GetInt32());
        Assert.Equal(50000, tiers[49].GetProperty("requiredXp").GetInt32());

        Assert.All(tiers, t =>
        {
            Assert.False(t.GetProperty("unlocked").GetBoolean());
            Assert.False(t.GetProperty("freeReward").GetProperty("claimed").GetBoolean());
            Assert.False(t.GetProperty("royalReward").GetProperty("claimed").GetBoolean());
        });
    }

    [Fact]
    public async Task SeasonXp_AdvancesOnValidOnlineMatchCycle4AndDailyQuestClaim_AndEnforcesAntiFarming()
    {
        var p1 = await LoginGuestAsync("پهلوانِ اول");
        var p2 = await LoginGuestAsync("پهلوانِ دوم");
        using var client1 = p1.Client;
        using var client2 = p2.Client;

        // 1) Private room at Cycle 6 -> 0 Season XP (anti-farming)
        await SettleSyntheticMatchAsync(p1.UserId, "پهلوانِ اول", p2.UserId, "پهلوانِ دوم", isPublic: false, cyclesPlayed: 6);
        var afterPrivate = await client1.GetFromJsonAsync<JsonElement>("/api/season/current", JsonOpts);
        Assert.Equal(0, afterPrivate.GetProperty("seasonXp").GetInt32());

        // 2) Public room at Cycle 3 -> 0 Season XP (anti-farming: < Cycle 4)
        await SettleSyntheticMatchAsync(p1.UserId, "پهلوانِ اول", p2.UserId, "پهلوانِ دوم", isPublic: true, cyclesPlayed: 3);
        var afterShortPublic = await client1.GetFromJsonAsync<JsonElement>("/api/season/current", JsonOpts);
        Assert.Equal(0, afterShortPublic.GetProperty("seasonXp").GetInt32());

        // 3) Valid public room at Cycle 4 -> advances Season XP for winner and participant
        await SettleSyntheticMatchAsync(p1.UserId, "پهلوانِ اول", p2.UserId, "پهلوانِ دوم", isPublic: true, cyclesPlayed: 4);
        var afterValid1 = await client1.GetFromJsonAsync<JsonElement>("/api/season/current", JsonOpts);
        var winnerXp = afterValid1.GetProperty("seasonXp").GetInt32();
        Assert.True(winnerXp >= 500, $"Expected winner to earn >= 500 Season XP, got {winnerXp}");

        var afterValid2 = await client2.GetFromJsonAsync<JsonElement>("/api/season/current", JsonOpts);
        var participantXp = afterValid2.GetProperty("seasonXp").GetInt32();
        Assert.True(participantXp > 0 && participantXp < winnerXp,
            $"Expected participant to earn positive XP less than winner, got {participantXp} vs {winnerXp}");

        // 4) Daily quest claim advances Season XP by quest's rewardFarrahXp
        var questsResp = await client1.GetFromJsonAsync<JsonElement>("/api/quests", JsonOpts);
        var firstQuest = questsResp.GetProperty("quests").EnumerateArray().First();
        var questId = firstQuest.GetProperty("id").GetString()!;
        var questRewardXp = firstQuest.GetProperty("rewardFarrahXp").GetInt32();
        Assert.True(questRewardXp > 0);

        // Complete the quest in DB (testing the claim -> season XP seam)
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var questEntity = db.PlayerQuests.Single(q => q.Id == questId);
            questEntity.Progress = questEntity.Target;
            questEntity.Completed = true;
            await db.SaveChangesAsync();
        }

        var claimQuestResp = await client1.PostAsync($"/api/quests/{questId}/claim", null);
        Assert.Equal(HttpStatusCode.OK, claimQuestResp.StatusCode);

        var afterQuest = await client1.GetFromJsonAsync<JsonElement>("/api/season/current", JsonOpts);
        Assert.Equal(winnerXp + questRewardXp, afterQuest.GetProperty("seasonXp").GetInt32());
    }

    [Fact]
    public async Task SeasonTierClaim_AndRoyalPassUnlock_AreIdempotent_AndCreditWalletOrGrantCosmetics()
    {
        var login = await LoginGuestAsync("گردآفریدِ فصل");
        using var client = login.Client;

        // Earn >= 2000 Season XP through 4 valid online victories (600 * 4 = 2400 -> Tier 2)
        for (var i = 0; i < 4; i++)
        {
            await SettleSyntheticMatchAsync(login.UserId, "گردآفریدِ فصل", null, "حریف", isPublic: true, cyclesPlayed: 4);
        }

        var season = await client.GetFromJsonAsync<JsonElement>("/api/season/current", JsonOpts);
        Assert.True(season.GetProperty("currentTier").GetInt32() >= 2);
        var royalCost = season.GetProperty("royalPassGemCost").GetInt32();

        // 1) Locked tier (tier 50) rejected with 409 Conflict
        var lockedResp = await client.PostAsJsonAsync("/api/season/claim/50", new { track = "free" });
        Assert.Equal(HttpStatusCode.Conflict, lockedResp.StatusCode);

        // 2) Free tier 1 claim succeeds and credits wallet
        var walletBefore = await client.GetFromJsonAsync<JsonElement>("/api/wallet", JsonOpts);
        var goldBefore = walletBefore.GetProperty("treasuryGold").GetInt32();

        var claimFree1 = await client.PostAsJsonAsync("/api/season/claim/1", new { track = "free" });
        Assert.Equal(HttpStatusCode.OK, claimFree1.StatusCode);
        var claimFree1Body = await claimFree1.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.False(claimFree1Body.GetProperty("alreadyClaimed").GetBoolean());
        var tier1Gold = claimFree1Body.GetProperty("reward").GetProperty("amount").GetInt32();
        Assert.True(tier1Gold > 0);

        var walletAfterFree1 = await client.GetFromJsonAsync<JsonElement>("/api/wallet", JsonOpts);
        Assert.Equal(goldBefore + tier1Gold, walletAfterFree1.GetProperty("treasuryGold").GetInt32());

        // 3) Duplicate free tier 1 claim is idempotent (no double credit)
        var claimFree1Dup = await client.PostAsJsonAsync("/api/season/claim/1", new { track = "free" });
        Assert.Equal(HttpStatusCode.OK, claimFree1Dup.StatusCode);
        var claimFree1DupBody = await claimFree1Dup.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.True(claimFree1DupBody.GetProperty("alreadyClaimed").GetBoolean());

        var walletAfterDup = await client.GetFromJsonAsync<JsonElement>("/api/wallet", JsonOpts);
        Assert.Equal(goldBefore + tier1Gold, walletAfterDup.GetProperty("treasuryGold").GetInt32());

        // 4) Royal track claim rejected with 403 Forbidden before unlocking پیمانِ شاهی
        var royalLockedResp = await client.PostAsJsonAsync("/api/season/claim/1", new { track = "royal" });
        Assert.Equal(HttpStatusCode.Forbidden, royalLockedResp.StatusCode);

        // 5) Unlock Royal Pass fails with 422 when gems are insufficient
        var unlockNoGems = await client.PostAsync("/api/season/royal-pass/unlock", null);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, unlockNoGems.StatusCode);

        // 6) Credit gems, then unlock Royal Pass (idempotently)
        var creditGems = await client.PostAsJsonAsync("/api/wallet/credit", new
        {
            currency = "farrah_gems",
            amount = royalCost + 100,
            idempotencyKey = $"test-royal-gems-{Guid.NewGuid():N}",
            reason = "test_seed"
        });
        creditGems.EnsureSuccessStatusCode();

        var unlockResp = await client.PostAsync("/api/season/royal-pass/unlock", null);
        Assert.Equal(HttpStatusCode.OK, unlockResp.StatusCode);
        var unlockBody = await unlockResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.False(unlockBody.GetProperty("alreadyUnlocked").GetBoolean());
        Assert.True(unlockBody.GetProperty("season").GetProperty("royalPassUnlocked").GetBoolean());
        Assert.Equal(100, unlockBody.GetProperty("wallet").GetProperty("farrahGems").GetInt32());

        // Second unlock is idempotent (no double debit)
        var unlockDup = await client.PostAsync("/api/season/royal-pass/unlock", null);
        Assert.Equal(HttpStatusCode.OK, unlockDup.StatusCode);
        var unlockDupBody = await unlockDup.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.True(unlockDupBody.GetProperty("alreadyUnlocked").GetBoolean());
        Assert.Equal(100, unlockDupBody.GetProperty("wallet").GetProperty("farrahGems").GetInt32());

        // 7) Royal tier 2 grants a cosmetic via ITreasuryService.GrantCosmeticAsync
        var tier2Royal = season.GetProperty("tiers")[1].GetProperty("royalReward");
        Assert.Equal("cosmetic", tier2Royal.GetProperty("type").GetString());
        var expectedCosmeticId = tier2Royal.GetProperty("cosmeticId").GetString()!;

        var claimRoyal2 = await client.PostAsJsonAsync("/api/season/claim/2", new { track = "royal" });
        Assert.Equal(HttpStatusCode.OK, claimRoyal2.StatusCode);
        var claimRoyal2Body = await claimRoyal2.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.False(claimRoyal2Body.GetProperty("alreadyClaimed").GetBoolean());

        var treasury = await client.GetFromJsonAsync<JsonElement>("/api/treasury", JsonOpts);
        var ownedIds = treasury.GetProperty("ownedCosmeticIds").EnumerateArray().Select(e => e.GetString()).ToHashSet();
        Assert.Contains(expectedCosmeticId, ownedIds);
    }

    [Fact]
    public async Task SeasonRollover_TracksPeakMmr_SendsSeasonEndRewardNotification_AppliesSoftMmrReset_AndStartsNextSeason()
    {
        var login = await LoginGuestAsync("کیخسروِ سپهر");
        using var client = login.Client;

        // 1) Raise player's MMR to 1700 (جهان‌پهلوانِ کیانی) and sync season progress so PeakMmr = 1700
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var profile = db.PlayerProfiles.Single(p => p.UserId == login.UserId);
            profile.Mmr = 1700;
            await db.SaveChangesAsync();
        }

        var peakSeason = await client.GetFromJsonAsync<JsonElement>("/api/season/current", JsonOpts);
        Assert.Equal("season-7-simurgh", peakSeason.GetProperty("seasonId").GetString());
        Assert.Equal(1700, peakSeason.GetProperty("peakMmr").GetInt32());
        Assert.Equal("jahan_pahlavan", peakSeason.GetProperty("peakLeagueTierId").GetString());

        // 2) Drop current MMR to 1500 before season ends (PeakMmr must remain 1700!)
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var profile = db.PlayerProfiles.Single(p => p.UserId == login.UserId);
            profile.Mmr = 1500;
            await db.SaveChangesAsync();
        }

        var walletBefore = await client.GetFromJsonAsync<JsonElement>("/api/wallet", JsonOpts);
        var goldBefore = walletBefore.GetProperty("treasuryGold").GetInt32();
        var gemsBefore = walletBefore.GetProperty("farrahGems").GetInt32();

        // 3) Advance FakeTime past the 60-day EndsAtUtc -> triggers rollover
        _factory.FakeTime.Advance(TimeSpan.FromDays(61));

        var nextSeason = await client.GetFromJsonAsync<JsonElement>("/api/season/current", JsonOpts);
        Assert.Equal(8, nextSeason.GetProperty("seasonNumber").GetInt32());
        Assert.NotEqual("season-7-simurgh", nextSeason.GetProperty("seasonId").GetString());
        Assert.Equal(0, nextSeason.GetProperty("seasonXp").GetInt32());
        Assert.Equal(0, nextSeason.GetProperty("currentTier").GetInt32());
        Assert.False(nextSeason.GetProperty("royalPassUnlocked").GetBoolean());

        // 4) Soft MMR reset formula: NewMmr = (int)Math.Round(0.7 * 1500 + 0.3 * 2500) = 1800
        var expectedNewMmr = (int)Math.Round(0.7 * 1500 + 0.3 * 2500);
        var profileAfter = await client.GetFromJsonAsync<JsonElement>("/api/profile/me", JsonOpts);
        Assert.Equal(expectedNewMmr, profileAfter.GetProperty("mmr").GetInt32());

        // 5) Season-end reward based on PeakMmr (جهان‌پهلوانِ کیانی) was credited & notified
        var walletAfter = await client.GetFromJsonAsync<JsonElement>("/api/wallet", JsonOpts);
        Assert.True(walletAfter.GetProperty("treasuryGold").GetInt32() > goldBefore);
        Assert.True(walletAfter.GetProperty("farrahGems").GetInt32() > gemsBefore);

        var notifications = await client.GetFromJsonAsync<JsonElement>("/api/notifications", JsonOpts);
        var seasonNotif = notifications.GetProperty("notifications")
            .EnumerateArray()
            .FirstOrDefault(n => n.GetProperty("type").GetString() == "season_reward");
        Assert.Equal(JsonValueKind.Object, seasonNotif.ValueKind);
        Assert.Contains("جهان‌پهلوانِ کیانی", seasonNotif.GetProperty("body").GetString()!);

        // 6) Subsequent GET /api/season/current does not double-reset or double-reward
        var goldAfterRollover = walletAfter.GetProperty("treasuryGold").GetInt32();
        var nextSeasonAgain = await client.GetFromJsonAsync<JsonElement>("/api/season/current", JsonOpts);
        Assert.Equal(8, nextSeasonAgain.GetProperty("seasonNumber").GetInt32());
        var walletStill = await client.GetFromJsonAsync<JsonElement>("/api/wallet", JsonOpts);
        Assert.Equal(goldAfterRollover, walletStill.GetProperty("treasuryGold").GetInt32());
    }
}
