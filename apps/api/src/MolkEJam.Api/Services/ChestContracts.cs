using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Localization;
using MolkEJam.Api.Data;

namespace MolkEJam.Api.Services;


public sealed record ChestTierSpec(
    string Tier,
    string NameFa,
    TimeSpan UnlockDuration,
    int BaseTreasuryGold
);

public sealed record CosmeticCatalogItem(
    string CosmeticId,
    string NameFa,
    string Category,
    string Rarity,
    int DuplicateGoldValue
);

public sealed record FreeChestStatusDto(
    int Charges,
    int MaxCharges,
    int RechargeHours,
    DateTime? NextChargeAtUtc,
    int RemainingSeconds,
    bool IsReady
);

public sealed record PlayerChestDto(
    string Id,
    string Tier,
    string TierNameFa,
    int SlotIndex,
    string Status,
    int UnlockDurationSeconds,
    DateTime GrantedAtUtc,
    DateTime? UnlockStartedAtUtc,
    DateTime? UnlocksAtUtc,
    int RemainingSeconds,
    int SpeedupGemCost,
    bool SpeedupUsed
);

public sealed record ChestOverviewDto(
    DateTime ServerNowUtc,
    FreeChestStatusDto FreeChest,
    int MaxVictorySlots,
    IReadOnlyList<PlayerChestDto> VictoryChests
);

public sealed record OpenedCosmeticRewardDto(
    string CosmeticId,
    string NameFa,
    string Category,
    string Rarity,
    bool IsDuplicate,
    int DuplicateGoldAwarded
);

public sealed record OpenChestResponseDto(
    string? ChestId,
    string Tier,
    string TierNameFa,
    int TreasuryGoldAwarded,
    int TotalTreasuryGoldAwarded,
    OpenedCosmeticRewardDto Cosmetic,
    WalletSnapshotDto Wallet,
    ChestOverviewDto Overview
);

public sealed record SpeedupChestResponseDto(
    PlayerChestDto Chest,
    int GemsSpent,
    WalletSnapshotDto Wallet,
    ChestOverviewDto Overview
);

public enum ChestActionError
{
    None,
    NotFound,
    NotReady,
    AlreadyOpened,
    NotStarted,
    AlreadyStarted,
    AnotherChestUnlocking,
    AlreadyReady,
    InsufficientGems,
    WalletError
}

public sealed record ChestActionResult<T>(
    ChestActionError Error,
    string? ErrorCode,
    string? ErrorMessage,
    T? Data
);

public interface IChestService
{
    Task<ChestOverviewDto> GetOverviewAsync(string userId, CancellationToken ct = default);
    Task<ChestActionResult<OpenChestResponseDto>> OpenFreeChestAsync(string userId, CancellationToken ct = default);
    Task<ChestActionResult<PlayerChestDto>> StartVictoryChestAsync(string userId, string chestId, CancellationToken ct = default);
    Task<ChestActionResult<OpenChestResponseDto>> OpenVictoryChestAsync(string userId, string chestId, CancellationToken ct = default);
    Task<ChestActionResult<SpeedupChestResponseDto>> SpeedupVictoryChestAsync(string userId, string chestId, CancellationToken ct = default);
    Task<PlayerChestDto?> GrantVictoryChestForMatchAsync(string userId, Guid matchId, CancellationToken ct = default);
}
