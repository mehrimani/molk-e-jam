using System.Globalization;
using System.Security.Cryptography;
using MolkEJam.Api.Localization;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;


public sealed partial class QuestsAndAchievementsService
{
    public async Task<AchievementsResponse?> GetAchievementsAsync(string userId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId)) return null;
        var userExists = await db.Users.AnyAsync(u => u.Id == userId, ct);
        if (!userExists) return null;

        var rows = await db.PlayerAchievements
            .AsNoTracking()
            .Where(a => a.UserId == userId)
            .ToListAsync(ct);

        var byId = rows.ToDictionary(r => r.AchievementId, StringComparer.Ordinal);
        var items = new List<AchievementItemDto>(QuestsAndAchievementsCatalog.Achievements.Count);

        var unlockedCount = 0;
        var claimedCount = 0;

        foreach (var def in QuestsAndAchievementsCatalog.Achievements)
        {
            byId.TryGetValue(def.Id, out var row);
            var unlocked = row?.Unlocked ?? false;
            var claimed = row?.Claimed ?? false;
            if (unlocked) unlockedCount++;
            if (claimed) claimedCount++;

            items.Add(MapAchievementDto(def, row));
        }

        var pinnedIds = rows
            .Where(r => r.IsPinned && r.Unlocked)
            .OrderBy(r => r.PinOrder ?? int.MaxValue)
            .Select(r => r.AchievementId)
            .Take(MaxPinnedAchievements)
            .ToList();

        return new AchievementsResponse(
            TotalCount: QuestsAndAchievementsCatalog.Achievements.Count,
            UnlockedCount: unlockedCount,
            ClaimedCount: claimedCount,
            PinnedAchievementIds: pinnedIds,
            Achievements: items
        );
    }

    public async Task<MetaActionResult<AchievementClaimResponse>> ClaimAchievementAsync(string userId, string achievementId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId) || string.IsNullOrWhiteSpace(achievementId))
            return Fail<AchievementClaimResponse>(MetaActionError.InvalidInput, "invalid_input", ApiText.Get("quests.invalid_achievement_id"));

        if (!QuestsAndAchievementsCatalog.AchievementsById.TryGetValue(achievementId, out var def))
            return Fail<AchievementClaimResponse>(MetaActionError.NotFound, "achievement_not_found", ApiText.Get("quests.achievement_not_found"));

        var row = await db.PlayerAchievements.FirstOrDefaultAsync(
            a => a.UserId == userId && a.AchievementId == achievementId, ct);

        if (row is null || !row.Unlocked)
            return Fail<AchievementClaimResponse>(MetaActionError.Conflict, "not_unlocked", ApiText.Get("quests.not_unlocked"));

        var profile = await db.PlayerProfiles.FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null)
            return Fail<AchievementClaimResponse>(MetaActionError.NotFound, "profile_not_found", ApiText.Get("quests.profile_not_found"));

        if (row.Claimed)
        {
            var currentWallet = await walletLedger.GetWalletAsync(userId, ct);
            return Ok(new AchievementClaimResponse(
                WasDuplicate: true,
                Achievement: MapAchievementDto(def, row),
                Wallet: currentWallet,
                FarrahXp: profile.FarrahXp,
                Level: profile.Level
            ));
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        WalletSnapshotDto? wallet = null;

        if (def.RewardGold > 0)
        {
            var goldResult = await walletLedger.CreditAsync(
                userId,
                WalletCurrencies.TreasuryGold,
                def.RewardGold,
                idempotencyKey: $"ach-claim:{userId}:{def.Id}:gold",
                reason: "achievement_reward",
                referenceId: def.Id,
                ct: ct);
            if (goldResult.Error != WalletMutationError.None)
                return Fail<AchievementClaimResponse>(MetaActionError.Conflict, "wallet_credit_failed", goldResult.ErrorMessage ?? ApiText.Get("quests.gold_credit_failed"));
            wallet = goldResult.Wallet;
        }

        if (def.RewardGems > 0)
        {
            var gemsResult = await walletLedger.CreditAsync(
                userId,
                WalletCurrencies.FarrahGems,
                def.RewardGems,
                idempotencyKey: $"ach-claim:{userId}:{def.Id}:gems",
                reason: "achievement_reward",
                referenceId: def.Id,
                ct: ct);
            if (gemsResult.Error != WalletMutationError.None)
                return Fail<AchievementClaimResponse>(MetaActionError.Conflict, "wallet_credit_failed", gemsResult.ErrorMessage ?? ApiText.Get("quests.gems_credit_failed"));
            wallet = gemsResult.Wallet;
        }

        wallet ??= await walletLedger.GetWalletAsync(userId, ct);

        var trackedProfile = await db.PlayerProfiles.FirstAsync(p => p.UserId == userId, ct);
        var trackedRow = await db.PlayerAchievements.FirstAsync(a => a.Id == row.Id, ct);

        if (!trackedRow.Claimed)
        {
            trackedRow.Claimed = true;
            trackedRow.ClaimedAtUtc = now;
            trackedRow.UpdatedAtUtc = now;

            if (def.RewardFarrahXp > 0)
            {
                trackedProfile.FarrahXp += def.RewardFarrahXp;
                trackedProfile.Level = PlayerLevelCurve.ApplyMonotonic(trackedProfile.Level, trackedProfile.FarrahXp);
                trackedProfile.UpdatedAtUtc = now;
            }

            await db.SaveChangesAsync(ct);
        }

        return Ok(new AchievementClaimResponse(
            WasDuplicate: false,
            Achievement: MapAchievementDto(def, trackedRow),
            Wallet: wallet,
            FarrahXp: trackedProfile.FarrahXp,
            Level: trackedProfile.Level
        ));
    }

    public async Task<MetaActionResult<PinAchievementsResponse>> PinAchievementsAsync(
        string userId,
        IReadOnlyList<string>? achievementIds,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId) || achievementIds is null)
            return Fail<PinAchievementsResponse>(MetaActionError.InvalidInput, "invalid_input", ApiText.Get("quests.invalid_pin_list"));

        var normalized = achievementIds
            .Where(id => !string.IsNullOrWhiteSpace(id))
            .Select(id => id.Trim())
            .ToList();

        if (normalized.Count > MaxPinnedAchievements)
            return Fail<PinAchievementsResponse>(MetaActionError.InvalidInput, "pin_limit_exceeded", ApiText.Get("quests.pin_limit_exceeded"));

        if (normalized.Distinct(StringComparer.Ordinal).Count() != normalized.Count)
            return Fail<PinAchievementsResponse>(MetaActionError.InvalidInput, "duplicate_achievement", ApiText.Get("quests.duplicate_achievement"));

        foreach (var id in normalized)
        {
            if (!QuestsAndAchievementsCatalog.AchievementsById.ContainsKey(id))
                return Fail<PinAchievementsResponse>(MetaActionError.InvalidInput, "unknown_achievement", ApiText.Format("quests.unknown_achievement", id));
        }

        var profile = await db.PlayerProfiles.FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null)
            return Fail<PinAchievementsResponse>(MetaActionError.NotFound, "profile_not_found", ApiText.Get("quests.profile_not_found"));

        var userAchievements = await db.PlayerAchievements
            .Where(a => a.UserId == userId)
            .ToListAsync(ct);

        var unlockedById = userAchievements
            .Where(a => a.Unlocked)
            .ToDictionary(a => a.AchievementId, StringComparer.Ordinal);

        foreach (var id in normalized)
        {
            if (!unlockedById.ContainsKey(id))
                return Fail<PinAchievementsResponse>(MetaActionError.Conflict, "achievement_locked", ApiText.Get("quests.achievement_locked"));
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        foreach (var ach in userAchievements)
        {
            var pinIndex = normalized.IndexOf(ach.AchievementId);
            ach.IsPinned = pinIndex >= 0;
            ach.PinOrder = pinIndex >= 0 ? pinIndex : null;
            ach.UpdatedAtUtc = now;
        }

        profile.PinnedAchievementsJson = JsonSerializer.Serialize(normalized);
        profile.UpdatedAtUtc = now;

        await db.SaveChangesAsync(ct);
        return Ok(new PinAchievementsResponse(normalized));
    }

    public async Task ApplyMatchSettlementAsync(MatchSettlementContext context, CancellationToken ct = default)
    {
        // Strict anti-farming rule:
        // Private rooms NEVER count.
        // Public online matches ending before Cycle 4 NEVER count.
        // Only valid public online matches with Cycle >= 4 OR Campaign matches advance quests & achievements.
        var isCampaign = MatchEligibility.IsCampaignMatch(context.Room);
        var isValidOnline = MatchEligibility.IsEligibleForMetaProgression(context.Room) && context.Summary.CyclesPlayed >= MatchEligibility.MinValidCycles;
        if (!isCampaign && !isValidOnline)
            return;

        var state = context.Room.State;
        if (state is null) return;

        var (tehranDate, _, _) = GetTehranDayWindow();
        var now = timeProvider.GetUtcNow().UtcDateTime;

        foreach (var standing in context.Summary.Standings)
        {
            if (string.IsNullOrWhiteSpace(standing.UserId)) continue;
            var userId = standing.UserId;

            var userExists = await db.Users.AnyAsync(u => u.Id == userId, ct);
            if (!userExists) continue;

            var playerState = state.Players.FirstOrDefault(p => p.Id == standing.PlayerId);
            if (playerState is null) continue;

            var metrics = ComputePlayerMatchMetrics(context, standing, playerState, isCampaign);

            // 1) Advance today's daily quests
            var (quests, _) = await EnsureDailyQuestsAsync(userId, tehranDate, ct);
            foreach (var quest in quests)
            {
                if (quest.Claimed || quest.Completed) continue;
                if (!QuestsAndAchievementsCatalog.DailyQuestsById.TryGetValue(quest.QuestDefinitionId, out var def))
                    continue;
                if (!metrics.TryGetValue(def.Metric, out var delta) || delta <= 0)
                    continue;

                quest.Progress = Math.Min(quest.Target, quest.Progress + delta);
                if (quest.Progress >= quest.Target)
                {
                    quest.Completed = true;
                }
                quest.UpdatedAtUtc = now;
            }

            // 2) Advance matching achievements in the 140-item catalog
            var existingAchievements = await db.PlayerAchievements
                .Where(a => a.UserId == userId)
                .ToDictionaryAsync(a => a.AchievementId, StringComparer.Ordinal, ct);

            foreach (var def in QuestsAndAchievementsCatalog.Achievements)
            {
                if (!metrics.TryGetValue(def.Metric, out var delta) || delta <= 0)
                    continue;

                if (!existingAchievements.TryGetValue(def.Id, out var row))
                {
                    row = new PlayerAchievementEntity
                    {
                        UserId = userId,
                        AchievementId = def.Id,
                        Progress = 0,
                        Unlocked = false,
                        Claimed = false,
                        UpdatedAtUtc = now
                    };
                    db.PlayerAchievements.Add(row);
                    existingAchievements[def.Id] = row;
                }

                if (row.Progress < def.Target)
                {
                    row.Progress = Math.Min(def.Target, row.Progress + delta);
                }

                if (!row.Unlocked && row.Progress >= def.Target)
                {
                    row.Unlocked = true;
                    row.UnlockedAtUtc = now;
                }

                row.UpdatedAtUtc = now;
            }
        }

        await db.SaveChangesAsync(ct);
    }

    private static Dictionary<string, int> ComputePlayerMatchMetrics(
        MatchSettlementContext context,
        MatchStandingDto standing,
        PlayerState playerState,
        bool isCampaign)
    {
        var state = context.Room.State!;
        var isWinner = string.Equals(context.Summary.WinnerPlayerId, standing.PlayerId, StringComparison.Ordinal);

        var ownedProperties = 0;
        var caravanserais = 0;
        var fortresses = 0;

        foreach (var (_, prop) in state.Properties)
        {
            if (!string.Equals(prop.OwnerId, standing.PlayerId, StringComparison.Ordinal))
                continue;
            ownedProperties++;
            if (prop.Level >= 5)
            {
                fortresses++;
            }
            else if (prop.Level > 0)
            {
                caravanserais += prop.Level;
            }
        }

        if (fortresses == 0 && playerState.FirstFortressBuilt)
        {
            fortresses = 1;
        }

        var metrics = new Dictionary<string, int>(StringComparer.Ordinal)
        {
            ["matches_completed"] = 1,
            ["matches_won"] = isWinner ? 1 : 0,
            ["cycles_played"] = Math.Max(0, context.Summary.CyclesPlayed),
            ["haft_khan_steps"] = Math.Max(0, playerState.HaftKhan),
            ["farrah_badges_earned"] = Math.Max(0, playerState.FarrahBadges),
            ["properties_owned"] = ownedProperties,
            ["caravanserais_built"] = caravanserais,
            ["fortresses_built"] = fortresses,
            ["laps_completed"] = Math.Max(playerState.LapCount, context.Summary.CyclesPlayed),
            ["net_worth_total"] = Math.Max(0, standing.NetWorth),
            ["survive_match"] = standing.Bankrupt ? 0 : 1,
            ["clean_match"] = standing.BotTakeoverActivated ? 0 : 1,
            ["campaign_wins"] = isCampaign && isWinner ? 1 : 0
        };

        if (!string.IsNullOrWhiteSpace(standing.TokenId))
        {
            metrics[$"hero_play_{standing.TokenId}"] = 1;
            if (isWinner)
            {
                metrics[$"hero_win_{standing.TokenId}"] = 1;
            }
        }

        return metrics;
    }


    private static AchievementItemDto MapAchievementDto(AchievementDefinition def, PlayerAchievementEntity? row) =>
        new(
            Id: def.Id,
            TitleFa: def.TitleFa,
            DescriptionFa: def.DescriptionFa,
            Category: def.Category,
            CategoryFa: def.CategoryFa,
            IconKey: def.IconKey,
            Metric: def.Metric,
            Progress: row?.Progress ?? 0,
            Target: def.Target,
            Unlocked: row?.Unlocked ?? false,
            UnlockedAtUtc: row?.UnlockedAtUtc,
            Claimed: row?.Claimed ?? false,
            ClaimedAtUtc: row?.ClaimedAtUtc,
            IsPinned: row?.IsPinned ?? false,
            PinOrder: row?.PinOrder,
            RewardGold: def.RewardGold,
            RewardGems: def.RewardGems,
            RewardFarrahXp: def.RewardFarrahXp
        );
}
