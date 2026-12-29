using System.Globalization;
using System.Security.Cryptography;
using MolkEJam.Api.Localization;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;


public sealed partial class QuestsAndAchievementsService(
    AppDbContext db,
    IWalletLedgerService walletLedger,
    ISeasonService seasonService,
    TimeProvider timeProvider) : IQuestsAndAchievementsService
{
    private const int MaxDailyRerolls = 1;
    private const int MaxPinnedAchievements = 3;
    private const int MinValidOnlineCycle = 4;

    private static readonly TimeZoneInfo TehranTimeZone = ResolveTehranTimeZone();

    private static TimeZoneInfo ResolveTehranTimeZone()
    {
        foreach (var id in new[] { "Asia/Tehran", "Iran Standard Time" })
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (TimeZoneNotFoundException)
            {
            }
            catch (InvalidTimeZoneException)
            {
            }
        }
        return TimeZoneInfo.CreateCustomTimeZone("Asia/Tehran", TimeSpan.FromHours(3.5), "Iran Standard Time", "Iran Standard Time");
    }

    private (string TehranDate, DateTime ResetsAtUtc, int SecondsUntilReset) GetTehranDayWindow()
    {
        var utcNow = timeProvider.GetUtcNow();
        var tehranNow = TimeZoneInfo.ConvertTime(utcNow, TehranTimeZone);
        var tehranDate = tehranNow.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var nextMidnightLocal = DateTime.SpecifyKind(tehranNow.Date.AddDays(1), DateTimeKind.Unspecified);
        var resetsAtUtc = TimeZoneInfo.ConvertTimeToUtc(nextMidnightLocal, TehranTimeZone);
        var secondsUntilReset = Math.Max(1, (int)Math.Ceiling((resetsAtUtc - utcNow.UtcDateTime).TotalSeconds));
        return (tehranDate, resetsAtUtc, secondsUntilReset);
    }

    public async Task<DailyQuestsResponse?> GetDailyQuestsAsync(string userId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId)) return null;
        var userExists = await db.Users.AnyAsync(u => u.Id == userId, ct);
        if (!userExists) return null;

        var (tehranDate, resetsAtUtc, secondsUntilReset) = GetTehranDayWindow();
        var (quests, meta) = await EnsureDailyQuestsAsync(userId, tehranDate, ct);

        return new DailyQuestsResponse(
            TehranDate: tehranDate,
            ResetsAtUtc: resetsAtUtc,
            SecondsUntilReset: secondsUntilReset,
            RerollsRemaining: Math.Max(0, MaxDailyRerolls - meta.RerollsUsed),
            Quests: quests.OrderBy(q => q.SlotIndex).Select(MapQuestDto).ToList()
        );
    }

    public async Task<MetaActionResult<DailyQuestsResponse>> RerollDailyQuestAsync(string userId, string questId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId) || string.IsNullOrWhiteSpace(questId))
            return Fail<DailyQuestsResponse>(MetaActionError.InvalidInput, "invalid_input", ApiText.Get("quests.invalid_quest_id"));

        var (tehranDate, resetsAtUtc, secondsUntilReset) = GetTehranDayWindow();
        var (quests, meta) = await EnsureDailyQuestsAsync(userId, tehranDate, ct);

        var targetQuest = quests.FirstOrDefault(q => string.Equals(q.Id, questId, StringComparison.Ordinal));
        if (targetQuest is null)
            return Fail<DailyQuestsResponse>(MetaActionError.NotFound, "quest_not_found", ApiText.Get("quests.quest_not_found_today"));

        if (targetQuest.Claimed)
            return Fail<DailyQuestsResponse>(MetaActionError.Conflict, "already_claimed", ApiText.Get("quests.already_claimed"));

        if (targetQuest.Completed)
            return Fail<DailyQuestsResponse>(MetaActionError.Conflict, "already_completed", ApiText.Get("quests.already_completed"));

        if (meta.RerollsUsed >= MaxDailyRerolls)
            return Fail<DailyQuestsResponse>(MetaActionError.Conflict, "reroll_limit_reached", ApiText.Get("quests.reroll_limit_reached"));

        var candidates = QuestsAndAchievementsCatalog.DailyQuests
            .Where(d => string.Equals(d.Difficulty, targetQuest.Difficulty, StringComparison.Ordinal) &&
                        !string.Equals(d.Id, targetQuest.QuestDefinitionId, StringComparison.Ordinal))
            .ToList();

        if (candidates.Count == 0)
            return Fail<DailyQuestsResponse>(MetaActionError.Conflict, "no_replacement", ApiText.Get("quests.no_replacement"));

        var replacementIdx = DeterministicIndex($"{userId}:{tehranDate}:{targetQuest.SlotIndex}:reroll:{meta.RerollsUsed}", candidates.Count);
        var replacement = candidates[replacementIdx];
        var now = timeProvider.GetUtcNow().UtcDateTime;

        targetQuest.QuestDefinitionId = replacement.Id;
        targetQuest.Progress = 0;
        targetQuest.Target = replacement.Target;
        targetQuest.Completed = false;
        targetQuest.UpdatedAtUtc = now;

        meta.RerollsUsed++;
        meta.UpdatedAtUtc = now;

        await db.SaveChangesAsync(ct);

        var response = new DailyQuestsResponse(
            TehranDate: tehranDate,
            ResetsAtUtc: resetsAtUtc,
            SecondsUntilReset: secondsUntilReset,
            RerollsRemaining: Math.Max(0, MaxDailyRerolls - meta.RerollsUsed),
            Quests: quests.OrderBy(q => q.SlotIndex).Select(MapQuestDto).ToList()
        );

        return Ok(response);
    }

    public async Task<MetaActionResult<QuestClaimResponse>> ClaimDailyQuestAsync(string userId, string questId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId) || string.IsNullOrWhiteSpace(questId))
            return Fail<QuestClaimResponse>(MetaActionError.InvalidInput, "invalid_input", ApiText.Get("quests.invalid_quest_id"));

        var quest = await db.PlayerQuests.FirstOrDefaultAsync(q => q.Id == questId && q.UserId == userId, ct);
        if (quest is null)
            return Fail<QuestClaimResponse>(MetaActionError.NotFound, "quest_not_found", ApiText.Get("quests.quest_not_found"));

        if (!quest.Completed)
            return Fail<QuestClaimResponse>(MetaActionError.Conflict, "not_completed", ApiText.Get("quests.not_completed"));

        var profile = await db.PlayerProfiles.FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null)
            return Fail<QuestClaimResponse>(MetaActionError.NotFound, "profile_not_found", ApiText.Get("quests.profile_not_found"));

        if (quest.Claimed)
        {
            var currentWallet = await walletLedger.GetWalletAsync(userId, ct);
            return Ok(new QuestClaimResponse(
                WasDuplicate: true,
                Quest: MapQuestDto(quest),
                Wallet: currentWallet,
                FarrahXp: profile.FarrahXp,
                Level: profile.Level
            ));
        }

        if (!QuestsAndAchievementsCatalog.DailyQuestsById.TryGetValue(quest.QuestDefinitionId, out var def))
            return Fail<QuestClaimResponse>(MetaActionError.NotFound, "definition_not_found", ApiText.Get("quests.definition_not_found"));

        var now = timeProvider.GetUtcNow().UtcDateTime;
        WalletSnapshotDto? wallet = null;

        if (def.RewardGold > 0)
        {
            var goldResult = await walletLedger.CreditAsync(
                userId,
                WalletCurrencies.TreasuryGold,
                def.RewardGold,
                idempotencyKey: $"quest-claim:{userId}:{quest.Id}:gold",
                reason: "daily_quest_reward",
                referenceId: quest.Id,
                ct: ct);
            if (goldResult.Error != WalletMutationError.None)
                return Fail<QuestClaimResponse>(MetaActionError.Conflict, "wallet_credit_failed", goldResult.ErrorMessage ?? ApiText.Get("quests.gold_credit_failed"));
            wallet = goldResult.Wallet;
        }

        if (def.RewardGems > 0)
        {
            var gemsResult = await walletLedger.CreditAsync(
                userId,
                WalletCurrencies.FarrahGems,
                def.RewardGems,
                idempotencyKey: $"quest-claim:{userId}:{quest.Id}:gems",
                reason: "daily_quest_reward",
                referenceId: quest.Id,
                ct: ct);
            if (gemsResult.Error != WalletMutationError.None)
                return Fail<QuestClaimResponse>(MetaActionError.Conflict, "wallet_credit_failed", gemsResult.ErrorMessage ?? ApiText.Get("quests.gems_credit_failed"));
            wallet = gemsResult.Wallet;
        }

        wallet ??= await walletLedger.GetWalletAsync(userId, ct);

        // Reload profile after wallet mutations to avoid stale tracking
        var trackedProfile = await db.PlayerProfiles.FirstAsync(p => p.UserId == userId, ct);
        var trackedQuest = await db.PlayerQuests.FirstAsync(q => q.Id == quest.Id, ct);

        if (!trackedQuest.Claimed)
        {
            trackedQuest.Claimed = true;
            trackedQuest.ClaimedAtUtc = now;
            trackedQuest.UpdatedAtUtc = now;

            if (def.RewardFarrahXp > 0)
            {
                trackedProfile.FarrahXp += def.RewardFarrahXp;
                trackedProfile.Level = PlayerLevelCurve.ApplyMonotonic(trackedProfile.Level, trackedProfile.FarrahXp);
                trackedProfile.UpdatedAtUtc = now;
            }

            await db.SaveChangesAsync(ct);

            if (def.RewardFarrahXp > 0)
            {
                await seasonService.AddSeasonXpAsync(userId, def.RewardFarrahXp, "daily_quest", ct);
            }
        }

        return Ok(new QuestClaimResponse(
            WasDuplicate: false,
            Quest: MapQuestDto(trackedQuest),
            Wallet: wallet,
            FarrahXp: trackedProfile.FarrahXp,
            Level: trackedProfile.Level
        ));
    }


    private async Task<(List<PlayerQuestEntity> Quests, PlayerDailyQuestMetaEntity Meta)> EnsureDailyQuestsAsync(
        string userId,
        string tehranDate,
        CancellationToken ct)
    {
        var quests = await db.PlayerQuests
            .Where(q => q.UserId == userId && q.TehranDate == tehranDate)
            .OrderBy(q => q.SlotIndex)
            .ToListAsync(ct);

        var meta = await db.PlayerDailyQuestMetas
            .FirstOrDefaultAsync(m => m.UserId == userId && m.TehranDate == tehranDate, ct);

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var changed = false;

        if (meta is null)
        {
            meta = new PlayerDailyQuestMetaEntity
            {
                UserId = userId,
                TehranDate = tehranDate,
                RerollsUsed = 0,
                UpdatedAtUtc = now
            };
            db.PlayerDailyQuestMetas.Add(meta);
            changed = true;
        }

        string[] tiers = ["easy", "medium", "epic"];
        for (var slot = 0; slot < tiers.Length; slot++)
        {
            if (quests.Any(q => q.SlotIndex == slot)) continue;

            var tier = tiers[slot];
            var pool = QuestsAndAchievementsCatalog.DailyQuests
                .Where(d => string.Equals(d.Difficulty, tier, StringComparison.Ordinal))
                .ToList();

            var chosen = pool[DeterministicIndex($"{userId}:{tehranDate}:slot:{slot}", pool.Count)];
            var entity = new PlayerQuestEntity
            {
                Id = Guid.NewGuid().ToString("N"),
                UserId = userId,
                TehranDate = tehranDate,
                SlotIndex = slot,
                QuestDefinitionId = chosen.Id,
                Difficulty = tier,
                Progress = 0,
                Target = chosen.Target,
                Completed = false,
                Claimed = false,
                UpdatedAtUtc = now
            };
            db.PlayerQuests.Add(entity);
            quests.Add(entity);
            changed = true;
        }

        if (changed)
        {
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException)
            {
                db.ChangeTracker.Clear();
                quests = await db.PlayerQuests
                    .Where(q => q.UserId == userId && q.TehranDate == tehranDate)
                    .OrderBy(q => q.SlotIndex)
                    .ToListAsync(ct);
                meta = await db.PlayerDailyQuestMetas
                    .FirstAsync(m => m.UserId == userId && m.TehranDate == tehranDate, ct);
            }
        }

        return (quests, meta);
    }

    private static int DeterministicIndex(string seed, int count)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(seed));
        var value = BitConverter.ToUInt32(hash, 0);
        return (int)(value % (uint)count);
    }

    private static DailyQuestDto MapQuestDto(PlayerQuestEntity q)
    {
        var def = QuestsAndAchievementsCatalog.DailyQuestsById.TryGetValue(q.QuestDefinitionId, out var found)
            ? found
            : QuestsAndAchievementsCatalog.DailyQuests[0];

        return new DailyQuestDto(
            Id: q.Id,
            QuestDefinitionId: q.QuestDefinitionId,
            Difficulty: q.Difficulty,
            TitleFa: def.TitleFa,
            DescriptionFa: def.DescriptionFa,
            Metric: def.Metric,
            Progress: q.Progress,
            Target: q.Target,
            Completed: q.Completed,
            Claimed: q.Claimed,
            RewardGold: def.RewardGold,
            RewardGems: def.RewardGems,
            RewardFarrahXp: def.RewardFarrahXp,
            ImageKey: def.ImageKey
        );
    }



    private static MetaActionResult<T> Ok<T>(T data) => new(MetaActionError.None, null, null, data);
    private static MetaActionResult<T> Fail<T>(MetaActionError err, string code, string msg) => new(err, code, msg, default);
}
