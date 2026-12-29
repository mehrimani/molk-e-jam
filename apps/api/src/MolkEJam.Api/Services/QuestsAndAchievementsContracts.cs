using System.Globalization;
using System.Security.Cryptography;
using MolkEJam.Api.Localization;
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
