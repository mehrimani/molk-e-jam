using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;

public sealed record DailyQuestDto(
    string Id,
    string QuestDefinitionId,
    string Difficulty,
    string TitleFa,
    string DescriptionFa,
    string Metric,
    int Progress,
    int Target,
    bool Completed,
    bool Claimed,
    int RewardGold,
    int RewardGems,
    int RewardFarrahXp,
    string ImageKey
);

public sealed record DailyQuestsResponse(
    string TehranDate,
    DateTime ResetsAtUtc,
    int SecondsUntilReset,
    int RerollsRemaining,
    IReadOnlyList<DailyQuestDto> Quests
);

public sealed record QuestClaimResponse(
    bool WasDuplicate,
    DailyQuestDto Quest,
    WalletSnapshotDto? Wallet,
    int FarrahXp,
    int Level
);

public sealed record AchievementItemDto(
    string Id,
    string TitleFa,
    string DescriptionFa,
    string Category,
    string CategoryFa,
    string IconKey,
    string Metric,
    int Progress,
    int Target,
    bool Unlocked,
    DateTime? UnlockedAtUtc,
    bool Claimed,
    DateTime? ClaimedAtUtc,
    bool IsPinned,
    int? PinOrder,
    int RewardGold,
    int RewardGems,
    int RewardFarrahXp
);

public sealed record AchievementsResponse(
    int TotalCount,
    int UnlockedCount,
    int ClaimedCount,
    IReadOnlyList<string> PinnedAchievementIds,
    IReadOnlyList<AchievementItemDto> Achievements
);

public sealed record AchievementClaimResponse(
    bool WasDuplicate,
    AchievementItemDto Achievement,
    WalletSnapshotDto? Wallet,
    int FarrahXp,
    int Level
);

public sealed record PinAchievementsRequest(IReadOnlyList<string> AchievementIds);

public sealed record PinAchievementsResponse(IReadOnlyList<string> PinnedAchievementIds);

public enum MetaActionError
{
    None,
    NotFound,
    InvalidInput,
    Conflict
}

public sealed record MetaActionResult<T>(
    MetaActionError Error,
    string? Code,
    string? ErrorMessage,
    T? Data
);

public interface IQuestsAndAchievementsService
{
    Task<DailyQuestsResponse?> GetDailyQuestsAsync(string userId, CancellationToken ct = default);
    Task<MetaActionResult<DailyQuestsResponse>> RerollDailyQuestAsync(string userId, string questId, CancellationToken ct = default);
    Task<MetaActionResult<QuestClaimResponse>> ClaimDailyQuestAsync(string userId, string questId, CancellationToken ct = default);
    Task<AchievementsResponse?> GetAchievementsAsync(string userId, CancellationToken ct = default);
    Task<MetaActionResult<AchievementClaimResponse>> ClaimAchievementAsync(string userId, string achievementId, CancellationToken ct = default);
    Task<MetaActionResult<PinAchievementsResponse>> PinAchievementsAsync(string userId, IReadOnlyList<string>? achievementIds, CancellationToken ct = default);
    Task ApplyMatchSettlementAsync(MatchSettlementContext context, CancellationToken ct = default);
}

public sealed class QuestsAndAchievementsService(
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
        var tehranDate = tehranNow.ToString("yyyy-MM-dd");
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
            return Fail<DailyQuestsResponse>(MetaActionError.InvalidInput, "invalid_input", "شناسهٔ خوانِ روزانه نامعتبر است.");

        var (tehranDate, resetsAtUtc, secondsUntilReset) = GetTehranDayWindow();
        var (quests, meta) = await EnsureDailyQuestsAsync(userId, tehranDate, ct);

        var targetQuest = quests.FirstOrDefault(q => string.Equals(q.Id, questId, StringComparison.Ordinal));
        if (targetQuest is null)
            return Fail<DailyQuestsResponse>(MetaActionError.NotFound, "quest_not_found", "خوانِ روزانهٔ مورد نظر برای امروز یافت نشد.");

        if (targetQuest.Claimed)
            return Fail<DailyQuestsResponse>(MetaActionError.Conflict, "already_claimed", "جایزهٔ این خوانِ روزانه پیش‌تر دریافت شده است.");

        if (targetQuest.Completed)
            return Fail<DailyQuestsResponse>(MetaActionError.Conflict, "already_completed", "خوانِ روزانهٔ تکمیل‌شده قابل تعویض نیست.");

        if (meta.RerollsUsed >= MaxDailyRerolls)
            return Fail<DailyQuestsResponse>(MetaActionError.Conflict, "reroll_limit_reached", "سهمیهٔ ۱ بار تعویض رایگانِ امروز مصرف شده است.");

        var candidates = QuestsAndAchievementsCatalog.DailyQuests
            .Where(d => string.Equals(d.Difficulty, targetQuest.Difficulty, StringComparison.Ordinal) &&
                        !string.Equals(d.Id, targetQuest.QuestDefinitionId, StringComparison.Ordinal))
            .ToList();

        if (candidates.Count == 0)
            return Fail<DailyQuestsResponse>(MetaActionError.Conflict, "no_replacement", "آزمون جایگزینی برای این سطح یافت نشد.");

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
            return Fail<QuestClaimResponse>(MetaActionError.InvalidInput, "invalid_input", "شناسهٔ خوانِ روزانه نامعتبر است.");

        var quest = await db.PlayerQuests.FirstOrDefaultAsync(q => q.Id == questId && q.UserId == userId, ct);
        if (quest is null)
            return Fail<QuestClaimResponse>(MetaActionError.NotFound, "quest_not_found", "خوانِ روزانه یافت نشد.");

        if (!quest.Completed)
            return Fail<QuestClaimResponse>(MetaActionError.Conflict, "not_completed", "این خوانِ روزانه هنوز تکمیل نشده است.");

        var profile = await db.PlayerProfiles.FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null)
            return Fail<QuestClaimResponse>(MetaActionError.NotFound, "profile_not_found", "پروفایل بازیکن یافت نشد.");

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
            return Fail<QuestClaimResponse>(MetaActionError.NotFound, "definition_not_found", "تعریف خوانِ روزانه یافت نشد.");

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
                return Fail<QuestClaimResponse>(MetaActionError.Conflict, "wallet_credit_failed", goldResult.ErrorMessage ?? "خطا در واریز زرِ خزانه.");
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
                return Fail<QuestClaimResponse>(MetaActionError.Conflict, "wallet_credit_failed", gemsResult.ErrorMessage ?? "خطا در واریز گوهرِ فَرّه.");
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
            return Fail<AchievementClaimResponse>(MetaActionError.InvalidInput, "invalid_input", "شناسهٔ نشانِ افتخار نامعتبر است.");

        if (!QuestsAndAchievementsCatalog.AchievementsById.TryGetValue(achievementId, out var def))
            return Fail<AchievementClaimResponse>(MetaActionError.NotFound, "achievement_not_found", "نشانِ افتخار مورد نظر یافت نشد.");

        var row = await db.PlayerAchievements.FirstOrDefaultAsync(
            a => a.UserId == userId && a.AchievementId == achievementId, ct);

        if (row is null || !row.Unlocked)
            return Fail<AchievementClaimResponse>(MetaActionError.Conflict, "not_unlocked", "این نشانِ افتخار هنوز باز نشده است.");

        var profile = await db.PlayerProfiles.FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null)
            return Fail<AchievementClaimResponse>(MetaActionError.NotFound, "profile_not_found", "پروفایل بازیکن یافت نشد.");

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
                return Fail<AchievementClaimResponse>(MetaActionError.Conflict, "wallet_credit_failed", goldResult.ErrorMessage ?? "خطا در واریز زرِ خزانه.");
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
                return Fail<AchievementClaimResponse>(MetaActionError.Conflict, "wallet_credit_failed", gemsResult.ErrorMessage ?? "خطا در واریز گوهرِ فَرّه.");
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
            return Fail<PinAchievementsResponse>(MetaActionError.InvalidInput, "invalid_input", "فهرست نشان‌های انتخابی نامعتبر است.");

        var normalized = achievementIds
            .Where(id => !string.IsNullOrWhiteSpace(id))
            .Select(id => id.Trim())
            .ToList();

        if (normalized.Count > MaxPinnedAchievements)
            return Fail<PinAchievementsResponse>(MetaActionError.InvalidInput, "pin_limit_exceeded", "حداکثر ۳ نشانِ افتخار قابل سنجاق کردن روی پروفایل است.");

        if (normalized.Distinct(StringComparer.Ordinal).Count() != normalized.Count)
            return Fail<PinAchievementsResponse>(MetaActionError.InvalidInput, "duplicate_achievement", "نشانِ افتخار تکراری در فهرست سنجاق مجاز نیست.");

        foreach (var id in normalized)
        {
            if (!QuestsAndAchievementsCatalog.AchievementsById.ContainsKey(id))
                return Fail<PinAchievementsResponse>(MetaActionError.InvalidInput, "unknown_achievement", $"نشانِ افتخار «{id}» معتبر نیست.");
        }

        var profile = await db.PlayerProfiles.FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null)
            return Fail<PinAchievementsResponse>(MetaActionError.NotFound, "profile_not_found", "پروفایل بازیکن یافت نشد.");

        var userAchievements = await db.PlayerAchievements
            .Where(a => a.UserId == userId)
            .ToListAsync(ct);

        var unlockedById = userAchievements
            .Where(a => a.Unlocked)
            .ToDictionary(a => a.AchievementId, StringComparer.Ordinal);

        foreach (var id in normalized)
        {
            if (!unlockedById.ContainsKey(id))
                return Fail<PinAchievementsResponse>(MetaActionError.Conflict, "achievement_locked", "تنها نشان‌های افتخارِ بازشده قابل سنجاق کردن هستند.");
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
        // Private rooms (اتاق دوستان) NEVER count.
        // Public online matches ending before Cycle 4 (سپهر ۴) NEVER count.
        // Only valid public online matches with Cycle >= 4 OR Campaign matches (کارزارِ هفت‌خوان) advance quests & achievements.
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

    private static MetaActionResult<T> Ok<T>(T data) => new(MetaActionError.None, null, null, data);
    private static MetaActionResult<T> Fail<T>(MetaActionError err, string code, string msg) => new(err, code, msg, default);
}

public sealed class QuestsAndAchievementsSettlementHook(IServiceScopeFactory scopeFactory) : IMatchSettlementHook
{
    public async Task OnMatchSettledAsync(MatchSettlementContext context, CancellationToken ct = default)
    {
        using var scope = scopeFactory.CreateScope();
        var service = scope.ServiceProvider.GetRequiredService<IQuestsAndAchievementsService>();
        await service.ApplyMatchSettlementAsync(context, ct);
    }
}
