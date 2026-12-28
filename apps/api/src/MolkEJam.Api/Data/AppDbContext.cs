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
    public string RoomCode { get; set; } = string.Empty;
    public string WinnerName { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public int CyclesPlayed { get; set; }
    public DateTime CompletedAtUtc { get; set; } = DateTime.UtcNow;
}

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<RoomSnapshotEntity> Rooms => Set<RoomSnapshotEntity>();
    public DbSet<MatchHistoryEntity> MatchHistory => Set<MatchHistoryEntity>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<RoomSnapshotEntity>().HasKey(r => r.RoomCode);
        modelBuilder.Entity<MatchHistoryEntity>().HasKey(m => m.Id);
    }
}
