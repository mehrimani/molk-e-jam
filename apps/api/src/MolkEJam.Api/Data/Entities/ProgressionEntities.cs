using MolkEJam.Api.Localization;

namespace MolkEJam.Api.Data;

public sealed class PlayerQuestEntity
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string UserId { get; set; } = string.Empty;
    public string TehranDate { get; set; } = string.Empty;
    public int SlotIndex { get; set; }
    public string QuestDefinitionId { get; set; } = string.Empty;
    public string Difficulty { get; set; } = "easy";
    public int Progress { get; set; }
    public int Target { get; set; }
    public bool Completed { get; set; }
    public bool Claimed { get; set; }
    public DateTime? ClaimedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public sealed class PlayerDailyQuestMetaEntity
{
    public long Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string TehranDate { get; set; } = string.Empty;
    public int RerollsUsed { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public sealed class PlayerAchievementEntity
{
    public long Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string AchievementId { get; set; } = string.Empty;
    public int Progress { get; set; }
    public bool Unlocked { get; set; }
    public DateTime? UnlockedAtUtc { get; set; }
    public bool Claimed { get; set; }
    public DateTime? ClaimedAtUtc { get; set; }
    public bool IsPinned { get; set; }
    public int? PinOrder { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public sealed class FreeChestStateEntity
{
    public string UserId { get; set; } = string.Empty;
    public int Charges { get; set; } = 1;
    public DateTime LastRechargeAtUtc { get; set; } = DateTime.UtcNow;
    public int FreeOpensCount { get; set; }
    public int VictoryChestsGrantedCount { get; set; }
}

public sealed class PlayerChestEntity
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string UserId { get; set; } = string.Empty;
    public string Tier { get; set; } = "bronze";
    public int SlotIndex { get; set; }
    public string Status { get; set; } = "locked";
    public int UnlockDurationSeconds { get; set; }
    public DateTime GrantedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? UnlockStartedAtUtc { get; set; }
    public DateTime? UnlocksAtUtc { get; set; }
    public DateTime? OpenedAtUtc { get; set; }
    public bool SpeedupUsed { get; set; }
    public Guid? SourceMatchId { get; set; }
}

public sealed class PlayerHeroStatsEntity
{
    public long Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string HeroId { get; set; } = string.Empty;
    public int MatchesPlayed { get; set; }
    public int Wins { get; set; }
    public int ZoorBazooBonus { get; set; }
    public int TakhtBonus { get; set; }
    public int KheradBonus { get; set; }
    public int PaydariBonus { get; set; }
    public int FarrahBonus { get; set; }
    public string RecentSamplesJson { get; set; } = "[]";
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public sealed class PlayerDailyMetricEntity
{
    public long Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string TehranDate { get; set; } = string.Empty;
    public int FarrahXpEarned { get; set; }
    public int MatchesCompleted { get; set; }
    public int Wins { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public sealed class CampaignProgressEntity
{
    public int Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public int Chapter { get; set; }
    public bool Completed { get; set; }
    public bool RewardClaimed { get; set; }
    public int Attempts { get; set; }
    public DateTime? FirstCompletedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public sealed class SeasonEntity
{
    public string Id { get; set; } = string.Empty;
    public int SeasonNumber { get; set; } = 7;
    public string TitleFa { get; set; } = string.Empty;
    public string SubtitleFa { get; set; } = string.Empty;
    public string BannerAssetKey { get; set; } = "tile_27_simurgh";
    public DateTime StartsAtUtc { get; set; }
    public DateTime EndsAtUtc { get; set; }
    public int TotalTiers { get; set; } = 50;
    public int XpPerTier { get; set; } = 1000;
    public int RoyalPassGemCost { get; set; } = 500;
    public bool IsActive { get; set; } = true;
    public DateTime? RolledOverAtUtc { get; set; }
}

public sealed class PlayerSeasonProgressEntity
{
    public long Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string SeasonId { get; set; } = string.Empty;
    public int SeasonXp { get; set; }
    public int CurrentTier { get; set; }
    public bool RoyalPassUnlocked { get; set; }
    public DateTime? RoyalPassUnlockedAtUtc { get; set; }
    public string ClaimedFreeTiersJson { get; set; } = "[]";
    public string ClaimedRoyalTiersJson { get; set; } = "[]";
    public int PeakMmr { get; set; } = 1000;
    public string PeakLeagueTierId { get; set; } = "marzban_3";
    public string PeakLeagueTierNameFa { get; set; } = ApiText.Get("defaults.default_tier_name");
    public bool SeasonEndRewardSent { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}
