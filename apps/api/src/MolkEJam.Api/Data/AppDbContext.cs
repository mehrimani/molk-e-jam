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
    public bool StartersLocked { get; set; }
    public string StarterHeroesJson { get; set; } = "[]";
    public string UnlockedHeroesJson { get; set; } = "[]";
    public int TreasuryGold { get; set; }
    public int FarrahGems { get; set; }
    public int FarrahXp { get; set; }
    public int Level { get; set; } = 1;
    public int Mmr { get; set; } = 1000;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    public UserEntity? User { get; set; }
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
    public DbSet<CampaignProgressEntity> CampaignProgress => Set<CampaignProgressEntity>();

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

        modelBuilder.Entity<CampaignProgressEntity>(e =>
        {
            e.HasKey(c => c.Id);
            e.HasIndex(c => new { c.UserId, c.Chapter }).IsUnique();
        });
    }
}
