using Microsoft.EntityFrameworkCore;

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

public sealed class UserEntity
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string? DeviceId { get; set; }
    public string AuthType { get; set; } = "guest";
    public string? PhoneNumber { get; set; }
    public string? OAuthProvider { get; set; }
    public string? OAuthSubject { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    public PlayerProfileEntity? Profile { get; set; }
    public WalletEntity? Wallet { get; set; }
}

public sealed class PlayerProfileEntity
{
    public string UserId { get; set; } = string.Empty;
    public string DisplayName { get; set; } = "پهلوانِ مهمان";
    public string PlayerTag { get; set; } = GeneratePlayerTag();
    public bool StartersLocked { get; set; }
    public string StarterHeroesJson { get; set; } = "[]";
    public string UnlockedHeroesJson { get; set; } = "[]";
    public int TreasuryGold { get; set; }
    public int FarrahGems { get; set; }
    public int FarrahXp { get; set; }
    public int Level { get; set; } = 1;
    public int Mmr { get; set; } = 1000;
    public int RankedMatchesPlayed { get; set; }
    public int RankedWins { get; set; }
    public int LeaverStrikes { get; set; }
    public DateTime? LastLeaverStrikeAtUtc { get; set; }
    public DateTime? QueueBanUntilUtc { get; set; }
    public string PinnedAchievementsJson { get; set; } = "[]";
    public string EquippedThemeId { get; set; } = "theme_lapis";
    public string EquippedDiceId { get; set; } = "dice_default_ivory";
    public string EquippedFrameId { get; set; } = "frame_default_gold";
    public string PinnedRelicIdsJson { get; set; } = "[]";
    public string PinnedRajazJson { get; set; } = "[]";
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    public UserEntity? User { get; set; }

    public static string GeneratePlayerTag()
    {
        const string chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        Span<char> code = stackalloc char[6];
        for (var i = 0; i < code.Length; i++)
        {
            code[i] = chars[Random.Shared.Next(chars.Length)];
        }
        return $"JAM-{new string(code)}";
    }
}

public sealed class RefreshTokenEntity
{
    public int Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string TokenHash { get; set; } = string.Empty;
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? RevokedAtUtc { get; set; }
    public string? ReplacedByTokenHash { get; set; }
}

public sealed class OtpChallengeEntity
{
    public int Id { get; set; }
    public string PhoneNumber { get; set; } = string.Empty;
    public string CodeHash { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAtUtc { get; set; }
    public bool Consumed { get; set; }
}

public sealed class WalletEntity
{
    public string UserId { get; set; } = string.Empty;
    public int TreasuryGold { get; set; }
    public int FarrahGems { get; set; }
    public long RowVersion { get; set; } = 1;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    public UserEntity? User { get; set; }
}

public sealed class WalletTransactionEntity
{
    public long Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string Currency { get; set; } = string.Empty;
    public string Direction { get; set; } = string.Empty;
    public int Amount { get; set; }
    public int SignedDelta { get; set; }
    public int BalanceAfter { get; set; }
    public string IdempotencyKey { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public string? ReferenceId { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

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

public sealed class PlayerOwnedCosmeticEntity
{
    public long Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string CosmeticId { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Rarity { get; set; } = "common";
    public DateTime AcquiredAtUtc { get; set; } = DateTime.UtcNow;
    public string Source { get; set; } = "royal_chest";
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

public sealed class NotificationEntity
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string UserId { get; set; } = string.Empty;
    public string Type { get; set; } = "system";
    public string Title { get; set; } = string.Empty;
    public string Body { get; set; } = string.Empty;
    public string? PayloadJson { get; set; }
    public bool IsRead { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ReadAtUtc { get; set; }
}

public sealed class FriendshipEntity
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string RequesterUserId { get; set; } = string.Empty;
    public string AddresseeUserId { get; set; } = string.Empty;
    public string Status { get; set; } = "pending";
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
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

public sealed class PaymentReceiptEntity
{
    public long Id { get; set; }
    public string ExternalReceiptId { get; set; } = string.Empty;
    public string UserId { get; set; } = string.Empty;
    public string Provider { get; set; } = string.Empty;
    public string SkuId { get; set; } = string.Empty;
    public string SkuType { get; set; } = string.Empty;
    public string Currency { get; set; } = "IRR";
    public decimal Amount { get; set; }
    public string Status { get; set; } = "verified";
    public string FulfillmentJson { get; set; } = "{}";
    public DateTime VerifiedAtUtc { get; set; } = DateTime.UtcNow;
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
    public string PeakLeagueTierNameFa { get; set; } = "مرزبانِ کیانی سوم";
    public bool SeasonEndRewardSent { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}
public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<RoomSnapshotEntity> Rooms => Set<RoomSnapshotEntity>();
    public DbSet<MatchHistoryEntity> MatchHistory => Set<MatchHistoryEntity>();
    public DbSet<UserEntity> Users => Set<UserEntity>();
    public DbSet<PlayerProfileEntity> PlayerProfiles => Set<PlayerProfileEntity>();
    public DbSet<RefreshTokenEntity> RefreshTokens => Set<RefreshTokenEntity>();
    public DbSet<OtpChallengeEntity> OtpChallenges => Set<OtpChallengeEntity>();
    public DbSet<WalletEntity> Wallets => Set<WalletEntity>();
    public DbSet<WalletTransactionEntity> WalletTransactions => Set<WalletTransactionEntity>();
    public DbSet<PlayerQuestEntity> PlayerQuests => Set<PlayerQuestEntity>();
    public DbSet<PlayerDailyQuestMetaEntity> PlayerDailyQuestMetas => Set<PlayerDailyQuestMetaEntity>();
    public DbSet<PlayerAchievementEntity> PlayerAchievements => Set<PlayerAchievementEntity>();
    public DbSet<FreeChestStateEntity> FreeChestStates => Set<FreeChestStateEntity>();
    public DbSet<PlayerChestEntity> PlayerChests => Set<PlayerChestEntity>();
    public DbSet<PlayerOwnedCosmeticEntity> PlayerOwnedCosmetics => Set<PlayerOwnedCosmeticEntity>();
    public DbSet<PlayerHeroStatsEntity> PlayerHeroStats => Set<PlayerHeroStatsEntity>();
    public DbSet<PlayerDailyMetricEntity> PlayerDailyMetrics => Set<PlayerDailyMetricEntity>();
    public DbSet<CampaignProgressEntity> CampaignProgress => Set<CampaignProgressEntity>();
    public DbSet<NotificationEntity> Notifications => Set<NotificationEntity>();
    public DbSet<FriendshipEntity> Friendships => Set<FriendshipEntity>();
    public DbSet<LiveEventEntity> LiveEvents => Set<LiveEventEntity>();
    public DbSet<PlayerEventProgressEntity> PlayerEventProgress => Set<PlayerEventProgressEntity>();
    public DbSet<PaymentReceiptEntity> PaymentReceipts => Set<PaymentReceiptEntity>();
    public DbSet<SeasonEntity> Seasons => Set<SeasonEntity>();
    public DbSet<PlayerSeasonProgressEntity> PlayerSeasonProgress => Set<PlayerSeasonProgressEntity>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<RoomSnapshotEntity>().HasKey(r => r.RoomCode);
        modelBuilder.Entity<MatchHistoryEntity>(e =>
        {
            e.HasKey(m => m.Id);
            e.HasIndex(m => m.MatchId).IsUnique();
        });

        modelBuilder.Entity<UserEntity>(e =>
        {
            e.HasKey(u => u.Id);
            e.HasIndex(u => u.DeviceId).IsUnique();
            e.HasIndex(u => u.PhoneNumber).IsUnique();
            e.HasIndex(u => new { u.OAuthProvider, u.OAuthSubject }).IsUnique();
            e.HasOne(u => u.Profile)
                .WithOne(p => p.User)
                .HasForeignKey<PlayerProfileEntity>(p => p.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(u => u.Wallet)
                .WithOne(w => w.User)
                .HasForeignKey<WalletEntity>(w => w.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<PlayerProfileEntity>(e =>
        {
            e.HasKey(p => p.UserId);
            e.HasIndex(p => p.PlayerTag).IsUnique();
        });

        modelBuilder.Entity<RefreshTokenEntity>(e =>
        {
            e.HasKey(rt => rt.Id);
            e.HasIndex(rt => rt.TokenHash).IsUnique();
            e.HasIndex(rt => rt.UserId);
        });

        modelBuilder.Entity<OtpChallengeEntity>(e =>
        {
            e.HasKey(o => o.Id);
            e.HasIndex(o => o.PhoneNumber);
        });

        modelBuilder.Entity<WalletEntity>(e =>
        {
            e.HasKey(w => w.UserId);
            e.Property(w => w.RowVersion).IsConcurrencyToken();
        });

        modelBuilder.Entity<WalletTransactionEntity>(e =>
        {
            e.HasKey(t => t.Id);
            e.HasIndex(t => t.IdempotencyKey).IsUnique();
            e.HasIndex(t => new { t.UserId, t.CreatedAtUtc });
        });

        modelBuilder.Entity<PlayerQuestEntity>(e =>
        {
            e.HasKey(q => q.Id);
            e.HasIndex(q => new { q.UserId, q.TehranDate, q.SlotIndex }).IsUnique();
            e.HasIndex(q => new { q.UserId, q.TehranDate });
        });

        modelBuilder.Entity<PlayerDailyQuestMetaEntity>(e =>
        {
            e.HasKey(m => m.Id);
            e.HasIndex(m => new { m.UserId, m.TehranDate }).IsUnique();
        });

        modelBuilder.Entity<PlayerAchievementEntity>(e =>
        {
            e.HasKey(a => a.Id);
            e.HasIndex(a => new { a.UserId, a.AchievementId }).IsUnique();
            e.HasIndex(a => a.UserId);
        });

        modelBuilder.Entity<FreeChestStateEntity>(e =>
        {
            e.HasKey(f => f.UserId);
        });

        modelBuilder.Entity<PlayerChestEntity>(e =>
        {
            e.HasKey(c => c.Id);
            e.HasIndex(c => new { c.UserId, c.Status });
            e.HasIndex(c => new { c.UserId, c.SourceMatchId });
        });

        modelBuilder.Entity<PlayerOwnedCosmeticEntity>(e =>
        {
            e.HasKey(c => c.Id);
            e.HasIndex(c => new { c.UserId, c.CosmeticId }).IsUnique();
        });

        modelBuilder.Entity<PlayerHeroStatsEntity>(e =>
        {
            e.HasKey(s => s.Id);
            e.HasIndex(s => new { s.UserId, s.HeroId }).IsUnique();
        });

        modelBuilder.Entity<PlayerDailyMetricEntity>(e =>
        {
            e.HasKey(m => m.Id);
            e.HasIndex(m => new { m.UserId, m.TehranDate }).IsUnique();
        });

        modelBuilder.Entity<CampaignProgressEntity>(e =>
        {
            e.HasKey(c => c.Id);
            e.HasIndex(c => new { c.UserId, c.Chapter }).IsUnique();
        });

        modelBuilder.Entity<NotificationEntity>(e =>
        {
            e.HasKey(n => n.Id);
            e.HasIndex(n => new { n.UserId, n.CreatedAtUtc });
            e.HasIndex(n => new { n.UserId, n.IsRead });
        });

        modelBuilder.Entity<FriendshipEntity>(e =>
        {
            e.HasKey(f => f.Id);
            e.HasIndex(f => new { f.RequesterUserId, f.AddresseeUserId }).IsUnique();
            e.HasIndex(f => f.RequesterUserId);
            e.HasIndex(f => f.AddresseeUserId);
        });

        modelBuilder.Entity<LiveEventEntity>(e =>
        {
            e.HasKey(ev => ev.Id);
            e.HasIndex(ev => new { ev.IsEnabled, ev.StartsAtUtc, ev.EndsAtUtc });
        });

        modelBuilder.Entity<PlayerEventProgressEntity>(e =>
        {
            e.HasKey(p => p.Id);
            e.HasIndex(p => new { p.UserId, p.EventId }).IsUnique();
        });

        modelBuilder.Entity<PaymentReceiptEntity>(e =>
        {
            e.HasKey(r => r.Id);
            e.HasIndex(r => r.ExternalReceiptId).IsUnique();
            e.HasIndex(r => new { r.UserId, r.SkuId });
        });

        modelBuilder.Entity<SeasonEntity>(e =>
        {
            e.HasKey(s => s.Id);
            e.HasIndex(s => s.IsActive);
            e.HasIndex(s => s.SeasonNumber).IsUnique();
        });

        modelBuilder.Entity<PlayerSeasonProgressEntity>(e =>
        {
            e.HasKey(p => p.Id);
            e.HasIndex(p => new { p.UserId, p.SeasonId }).IsUnique();
            e.HasIndex(p => p.SeasonId);
        });
    }
}
