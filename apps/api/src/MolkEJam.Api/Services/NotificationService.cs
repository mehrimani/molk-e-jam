using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Api.Hubs;

namespace MolkEJam.Api.Services;

public sealed record NotificationDto(
    string Id,
    string Type,
    string Title,
    string Body,
    string? PayloadJson,
    bool IsRead,
    DateTime CreatedAtUtc,
    DateTime? ReadAtUtc
);

public sealed record NotificationsResponseDto(
    int UnreadCount,
    IReadOnlyList<NotificationDto> Notifications
);

public sealed record NotificationReceivedEventDto(
    NotificationDto Notification,
    int UnreadCount
);

public sealed record MarkAllReadResponseDto(
    int MarkedCount,
    int UnreadCount
);

/// <summary>
/// Persists user notifications and delivers live NotificationReceived events on PresenceHub.
/// Reusable by social features (#16), royal chests (#9), and seasonal rewards (#14).
/// </summary>
public interface INotificationService
{
    Task<NotificationDto> SendAsync(
        string userId,
        string type,
        string title,
        string body,
        string? payloadJson = null,
        CancellationToken ct = default);

    Task<NotificationsResponseDto> GetNotificationsAsync(
        string userId,
        int limit = 50,
        CancellationToken ct = default);

    Task<MarkAllReadResponseDto> MarkAllReadAsync(
        string userId,
        CancellationToken ct = default);
}

public sealed class NotificationService(
    IServiceScopeFactory scopeFactory,
    IHubContext<PresenceHub> presenceHub,
    TimeProvider timeProvider) : INotificationService
{
    public async Task<NotificationDto> SendAsync(
        string userId,
        string type,
        string title,
        string body,
        string? payloadJson = null,
        CancellationToken ct = default)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var entity = new NotificationEntity
        {
            Id = Guid.NewGuid().ToString("N"),
            UserId = userId,
            Type = string.IsNullOrWhiteSpace(type) ? "system" : type.Trim(),
            Title = title,
            Body = body,
            PayloadJson = payloadJson,
            IsRead = false,
            CreatedAtUtc = now
        };

        int unreadCount;
        using (var scope = scopeFactory.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Notifications.Add(entity);
            await db.SaveChangesAsync(ct);
            unreadCount = await db.Notifications.CountAsync(n => n.UserId == userId && !n.IsRead, ct);
        }

        var dto = ToDto(entity);
        await presenceHub.Clients.User(userId).SendAsync(
            "NotificationReceived",
            new NotificationReceivedEventDto(dto, unreadCount),
            ct);

        return dto;
    }

    public async Task<NotificationsResponseDto> GetNotificationsAsync(
        string userId,
        int limit = 50,
        CancellationToken ct = default)
    {
        var take = Math.Clamp(limit, 1, 100);
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var unreadCount = await db.Notifications.CountAsync(n => n.UserId == userId && !n.IsRead, ct);
        var items = await db.Notifications
            .AsNoTracking()
            .Where(n => n.UserId == userId)
            .OrderByDescending(n => n.CreatedAtUtc)
            .Take(take)
            .ToListAsync(ct);

        return new NotificationsResponseDto(unreadCount, items.Select(ToDto).ToList());
    }

    public async Task<MarkAllReadResponseDto> MarkAllReadAsync(string userId, CancellationToken ct = default)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var unread = await db.Notifications
            .Where(n => n.UserId == userId && !n.IsRead)
            .ToListAsync(ct);

        foreach (var item in unread)
        {
            item.IsRead = true;
            item.ReadAtUtc = now;
        }

        if (unread.Count > 0)
        {
            await db.SaveChangesAsync(ct);
        }

        return new MarkAllReadResponseDto(unread.Count, 0);
    }

    private static NotificationDto ToDto(NotificationEntity e) =>
        new(e.Id, e.Type, e.Title, e.Body, e.PayloadJson, e.IsRead, e.CreatedAtUtc, e.ReadAtUtc);
}
