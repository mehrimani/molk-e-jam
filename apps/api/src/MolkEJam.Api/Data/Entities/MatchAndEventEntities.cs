namespace MolkEJam.Api.Data;

public sealed class RoomSnapshotEntity
{
    public string RoomCode { get; set; } = string.Empty;
    public Guid MatchId { get; set; }
    public string HostName { get; set; } = string.Empty;
    public string Mode { get; set; } = "advanced";
    public bool IsPublic { get; set; } = true;
    public bool IsRanked { get; set; }
    public int? CampaignChapter { get; set; }
    public string? CampaignUserId { get; set; }
    public string? LiveEventId { get; set; }
    public bool Started { get; set; }
    public bool Settled { get; set; }
    public string MembersJson { get; set; } = "[]";
    public string StateJson { get; set; } = "{}";
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public sealed class SettlementOutboxEntity
{
    public long Id { get; set; }
    public Guid MatchId { get; set; }
    public string RoomCode { get; set; } = string.Empty;
    public string HookName { get; set; } = string.Empty;
    public string PayloadJson { get; set; } = "{}";
    public string Status { get; set; } = "pending";
    public int Attempts { get; set; }
    public DateTime NextRetryAtUtc { get; set; } = DateTime.UtcNow;
    public string? LastError { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? CompletedAtUtc { get; set; }
}

public sealed class MatchHistoryEntity
{
    public int Id { get; set; }
    public Guid MatchId { get; set; } = Guid.NewGuid();
    public string RoomCode { get; set; } = string.Empty;
    public string WinnerName { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public int CyclesPlayed { get; set; }
    public DateTime CompletedAtUtc { get; set; } = DateTime.UtcNow;
}

public sealed class LiveEventEntity
{
    public string Id { get; set; } = string.Empty;
    public string TitleFa { get; set; } = string.Empty;
    public string SubtitleFa { get; set; } = string.Empty;
    public string BannerAssetKey { get; set; } = "tile_37_damavand";
    public string RecommendedTheme { get; set; } = "atash";
    public DateTime StartsAtUtc { get; set; }
    public DateTime EndsAtUtc { get; set; }
    public string EventModifierJson { get; set; } = "{}";
    public string MilestonesJson { get; set; } = "[]";
    public int PointsForParticipation { get; set; } = 250;
    public int PointsForVictory { get; set; } = 500;
    public bool IsEnabled { get; set; } = true;
}

public sealed class PlayerEventProgressEntity
{
    public int Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string EventId { get; set; } = string.Empty;
    public int EpicPoints { get; set; }
    public int MatchesPlayed { get; set; }
    public int MatchesWon { get; set; }
    public string ClaimedMilestonesJson { get; set; } = "[]";
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}
