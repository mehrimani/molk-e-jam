using System.Text.Json;
using MolkEJam.Api.Localization;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;

namespace MolkEJam.Api.Services;


public sealed record SeasonRewardDto(
    string Type,
    int Amount,
    string? CosmeticId,
    string LabelFa,
    bool Claimed,
    bool CanClaim
);

public sealed record SeasonTierDto(
    int Tier,
    int RequiredXp,
    bool Unlocked,
    SeasonRewardDto FreeReward,
    SeasonRewardDto RoyalReward
);

public sealed record SeasonOverviewDto(
    string SeasonId,
    int SeasonNumber,
    string TitleFa,
    string SubtitleFa,
    string FullNameFa,
    string BannerAssetKey,
    DateTime StartsAtUtc,
    DateTime EndsAtUtc,
    long RemainingSeconds,
    int TotalTiers,
    int XpPerTier,
    int MaxSeasonXp,
    int SeasonXp,
    int CurrentTier,
    int XpInCurrentTier,
    int ProgressPercent,
    bool RoyalPassUnlocked,
    int RoyalPassGemCost,
    int PeakMmr,
    string PeakLeagueTierId,
    string PeakLeagueTierNameFa,
    IReadOnlyList<SeasonTierDto> Tiers
);

public sealed record ClaimSeasonTierRequest(string Track);

public sealed record ClaimSeasonTierResponse(
    string SeasonId,
    int Tier,
    string Track,
    bool AlreadyClaimed,
    SeasonRewardDto Reward,
    WalletSnapshotDto? Wallet,
    SeasonOverviewDto Season
);

public sealed record UnlockRoyalPassResponse(
    string SeasonId,
    bool AlreadyUnlocked,
    int GemsSpent,
    WalletSnapshotDto Wallet,
    SeasonOverviewDto Season
);

public enum SeasonActionError
{
    None,
    UserNotFound,
    InvalidInput,
    TierLocked,
    RoyalPassRequired,
    InsufficientGems,
    Conflict
}

public sealed record SeasonActionResult<T>(
    SeasonActionError Error,
    string? Code,
    string? ErrorMessage,
    T? Data
);

public interface ISeasonService
{
    Task<SeasonEntity> EnsureActiveSeasonAsync(CancellationToken ct = default);
    Task<bool> RolloverIfEndedAsync(CancellationToken ct = default);
    Task<SeasonOverviewDto?> GetCurrentSeasonAsync(string userId, CancellationToken ct = default);
    Task AddSeasonXpAsync(string userId, int xpAmount, string source, CancellationToken ct = default);
    Task RecordMatchSeasonXpAsync(MatchSettlementContext context, CancellationToken ct = default);
    Task<SeasonActionResult<ClaimSeasonTierResponse>> ClaimTierRewardAsync(
        string userId,
        int tier,
        string? track,
        CancellationToken ct = default);
    Task<SeasonActionResult<UnlockRoyalPassResponse>> UnlockRoyalPassAsync(
        string userId,
        CancellationToken ct = default);
    Task<bool> UnlockRoyalPassFromIapAsync(
        string userId,
        string externalReceiptId,
        CancellationToken ct = default);
}
