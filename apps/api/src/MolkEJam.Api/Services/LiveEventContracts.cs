using System.Text.Json;
using MolkEJam.Api.Localization;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;


public sealed record LiveEventMilestoneDef(
    int Index,
    int RequiredPoints,
    string TitleFa,
    string RewardCurrency,
    int RewardAmount,
    string? RewardCosmeticId = null
);

public sealed record LiveEventMilestoneDto(
    int Index,
    int RequiredPoints,
    string TitleFa,
    string RewardCurrency,
    int RewardAmount,
    string? RewardCosmeticId,
    bool Unlocked,
    bool Claimed
);

public sealed record LiveEventActiveDto(
    string Id,
    string TitleFa,
    string SubtitleFa,
    string BannerAssetKey,
    string RecommendedTheme,
    DateTime StartsAtUtc,
    DateTime EndsAtUtc,
    long RemainingSeconds,
    EventModifier Modifier,
    int PointsForParticipation,
    int PointsForVictory,
    int EpicPoints,
    int MaxPoints,
    int MatchesPlayed,
    int MatchesWon,
    IReadOnlyList<LiveEventMilestoneDto> Milestones
);

public sealed record ActiveLiveEventResponse(
    bool Active,
    DateTime ServerNowUtc,
    LiveEventActiveDto? Event
);

public sealed record PlayLiveEventRequest(string? TokenId = null);

public sealed record PlayLiveEventResponse(
    string RoomCode,
    Guid MatchId,
    string EventId,
    string EventTitleFa,
    EventModifier Modifier,
    GameState State
);

public sealed record ClaimEventMilestoneResponse(
    string EventId,
    int MilestoneIndex,
    bool AlreadyClaimed,
    string RewardCurrency,
    int RewardAmount,
    string? RewardCosmeticId,
    int EpicPoints,
    IReadOnlyList<int> ClaimedMilestoneIndices,
    WalletSnapshotDto Wallet
);

public enum LiveEventActionError
{
    None,
    NotFound,
    Inactive,
    UserNotFound,
    InvalidMilestone,
    MilestoneLocked,
    HeroNotOwned
}

public sealed record LiveEventActionResult<T>(
    LiveEventActionError Error,
    string? ErrorMessage,
    T? Value
);
