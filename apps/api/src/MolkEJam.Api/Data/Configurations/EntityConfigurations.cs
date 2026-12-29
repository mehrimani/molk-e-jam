using Microsoft.EntityFrameworkCore;

namespace MolkEJam.Api.Data;

public static class EntityConfigurations
{
    public static void ApplyMolkEJamConfigurations(this ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<RoomSnapshotEntity>(e =>
        {
            e.HasKey(r => r.RoomCode);
            e.HasIndex(r => new { r.Started, r.UpdatedAtUtc });
            e.HasIndex(r => new { r.Settled, r.UpdatedAtUtc });
        });
        modelBuilder.Entity<MatchHistoryEntity>(e =>
        {
            e.HasKey(m => m.Id);
            e.HasIndex(m => m.MatchId).IsUnique();
            e.HasIndex(m => m.CompletedAtUtc);
        });
        modelBuilder.Entity<SettlementOutboxEntity>(e =>
        {
            e.HasKey(o => o.Id);
            e.HasIndex(o => new { o.MatchId, o.HookName }).IsUnique();
            e.HasIndex(o => new { o.Status, o.NextRetryAtUtc });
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
            e.HasIndex(rt => rt.ExpiresAtUtc);
        });

        modelBuilder.Entity<OtpChallengeEntity>(e =>
        {
            e.HasKey(o => o.Id);
            e.HasIndex(o => o.PhoneNumber);
            e.HasIndex(o => new { o.PhoneNumber, o.CreatedAtUtc });
            e.HasIndex(o => o.ExpiresAtUtc);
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

        modelBuilder.Entity<FreeChestStateEntity>(e => e.HasKey(f => f.UserId));

        modelBuilder.Entity<PlayerChestEntity>(e =>
        {
            e.HasKey(c => c.Id);
            e.HasIndex(c => new { c.UserId, c.Status });
            e.HasIndex(c => new { c.UserId, c.Status, c.UnlocksAtUtc });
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
            e.HasIndex(n => new { n.UserId, n.IsRead, n.CreatedAtUtc });
        });

        modelBuilder.Entity<DevicePushTokenEntity>(e =>
        {
            e.HasKey(t => t.Id);
            e.Property(t => t.Token).HasMaxLength(512).IsRequired();
            e.Property(t => t.Platform).HasMaxLength(16).IsRequired();
            e.HasIndex(t => t.Token).IsUnique();
            e.HasIndex(t => new { t.UserId, t.IsActive });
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
