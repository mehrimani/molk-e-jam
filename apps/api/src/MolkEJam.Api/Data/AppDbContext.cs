using Microsoft.EntityFrameworkCore;

namespace MolkEJam.Api.Data;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<RoomSnapshotEntity> Rooms => Set<RoomSnapshotEntity>();
    public DbSet<MatchHistoryEntity> MatchHistory => Set<MatchHistoryEntity>();
    public DbSet<SettlementOutboxEntity> SettlementOutbox => Set<SettlementOutboxEntity>();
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
    public DbSet<DevicePushTokenEntity> DevicePushTokens => Set<DevicePushTokenEntity>();
    public DbSet<FriendshipEntity> Friendships => Set<FriendshipEntity>();
    public DbSet<LiveEventEntity> LiveEvents => Set<LiveEventEntity>();
    public DbSet<PlayerEventProgressEntity> PlayerEventProgress => Set<PlayerEventProgressEntity>();
    public DbSet<PaymentReceiptEntity> PaymentReceipts => Set<PaymentReceiptEntity>();
    public DbSet<SeasonEntity> Seasons => Set<SeasonEntity>();
    public DbSet<PlayerSeasonProgressEntity> PlayerSeasonProgress => Set<PlayerSeasonProgressEntity>();

    protected override void OnModelCreating(ModelBuilder modelBuilder) =>
        modelBuilder.ApplyMolkEJamConfigurations();
}
