using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;

namespace MolkEJam.Api.Services;

public sealed record DatabaseCleanupReport(
    int DeletedRefreshTokens,
    int DeletedOtpChallenges,
    int DeletedNotifications,
    int DeletedRoomSnapshots,
    int DeletedInactivePushTokens = 0
);

public sealed class DatabaseCleanupWorker(
    IServiceScopeFactory scopeFactory,
    TimeProvider timeProvider,
    ILogger<DatabaseCleanupWorker> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromHours(6);
    private static readonly TimeSpan RefreshTokenRetentionAfterExpiry = TimeSpan.FromDays(7);
    private static readonly TimeSpan OtpRetention = TimeSpan.FromHours(24);
    private static readonly TimeSpan ReadNotificationRetention = TimeSpan.FromDays(30);
    private static readonly TimeSpan SettledRoomSnapshotRetention = TimeSpan.FromDays(3);
    private static readonly TimeSpan AbandonedRoomSnapshotRetention = TimeSpan.FromDays(7);
    private static readonly TimeSpan InactivePushTokenRetention = TimeSpan.FromDays(90);

    public async Task<DatabaseCleanupReport> RunCleanupOnceAsync(CancellationToken ct = default)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var refreshCutoff = now - RefreshTokenRetentionAfterExpiry;
        var deletedTokens = await db.RefreshTokens
            .Where(rt => rt.ExpiresAtUtc < refreshCutoff || (rt.RevokedAtUtc != null && rt.RevokedAtUtc < refreshCutoff))
            .ExecuteDeleteAsync(ct);

        var otpCutoff = now - OtpRetention;
        var deletedOtps = await db.OtpChallenges
            .Where(o => o.ExpiresAtUtc < otpCutoff || (o.Consumed && o.CreatedAtUtc < otpCutoff))
            .ExecuteDeleteAsync(ct);

        var notificationCutoff = now - ReadNotificationRetention;
        var deletedNotifications = await db.Notifications
            .Where(n => n.IsRead && n.CreatedAtUtc < notificationCutoff)
            .ExecuteDeleteAsync(ct);

        var settledRoomCutoff = now - SettledRoomSnapshotRetention;
        var abandonedRoomCutoff = now - AbandonedRoomSnapshotRetention;
        var deletedRooms = await db.Rooms
            .Where(r => (r.Settled && r.UpdatedAtUtc < settledRoomCutoff) || (!r.Started && r.UpdatedAtUtc < abandonedRoomCutoff))
            .ExecuteDeleteAsync(ct);

        var pushCutoff = now - InactivePushTokenRetention;
        var deletedPushTokens = await db.DevicePushTokens
            .Where(t => !t.IsActive && t.UpdatedAtUtc < pushCutoff)
            .ExecuteDeleteAsync(ct);

        var report = new DatabaseCleanupReport(deletedTokens, deletedOtps, deletedNotifications, deletedRooms, deletedPushTokens);
        if (deletedTokens + deletedOtps + deletedNotifications + deletedRooms + deletedPushTokens > 0)
        {
            logger.LogInformation(
                "Database cleanup completed: RefreshTokens={Tokens} OtpChallenges={Otps} Notifications={Notifications} Rooms={Rooms} PushTokens={PushTokens}",
                deletedTokens, deletedOtps, deletedNotifications, deletedRooms, deletedPushTokens);
        }

        return report;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await Task.Delay(Interval, timeProvider, stoppingToken);
                await RunCleanupOnceAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Database cleanup cycle failed.");
            }
        }
    }
}
