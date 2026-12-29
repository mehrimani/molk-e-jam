namespace MolkEJam.Api.Data;

public sealed class RoomSnapshotEntity
{
    public string RoomCode { get; set; } = string.Empty;
    public string HostName { get; set; } = string.Empty;
    public string Mode { get; set; } = "advanced";
    public bool IsPublic { get; set; } = true;
    public bool Started { get; set; }
    public string StateJson { get; set; } = "{}";
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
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
