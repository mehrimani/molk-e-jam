using System.Text.Json;
using MolkEJam.Api.Localization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Api.Hubs;

namespace MolkEJam.Api.Services;

public sealed record FriendRequestDto(string PlayerTag);

public sealed record FriendRequestCreatedDto(
    string FriendshipId,
    string TargetUserId,
    string TargetDisplayName,
    string TargetPlayerTag,
    string Status
);

public sealed record FriendDto(
    string FriendshipId,
    string UserId,
    string DisplayName,
    string PlayerTag,
    int Mmr,
    string PresenceStatus,
    string? ActiveRoomCode
);

public sealed record PendingFriendRequestDto(
    string FriendshipId,
    string UserId,
    string DisplayName,
    string PlayerTag,
    DateTime CreatedAtUtc
);

public sealed record FriendsOverviewResponseDto(
    string MyPlayerTag,
    IReadOnlyList<FriendDto> Friends,
    IReadOnlyList<PendingFriendRequestDto> IncomingRequests,
    IReadOnlyList<PendingFriendRequestDto> OutgoingRequests
);

public sealed record MatchInviteEventDto(
    string RoomCode,
    string SenderUserId,
    string SenderDisplayName,
    string SenderPlayerTag,
    DateTime SentAtUtc
);

public sealed record FriendPresenceChangedEventDto(
    string UserId,
    string Status,
    string? ActiveRoomCode
);

public enum SocialActionError
{
    None,
    InvalidInput,
    NotFound,
    Conflict,
    Forbidden
}

public sealed record SocialActionResult<T>(
    SocialActionError Error,
    string? ErrorMessage,
    string? Code,
    T? Data
);

public sealed class SocialService(
    IServiceScopeFactory scopeFactory,
    IPresenceStore presenceStore,
    INotificationService notificationService,
    IHubContext<PresenceHub> presenceHub,
    RoomManager roomManager,
    TimeProvider timeProvider)
{
    public async Task<SocialActionResult<FriendRequestCreatedDto>> RequestFriendByTagAsync(
        string requesterUserId,
        string? rawPlayerTag,
        CancellationToken ct = default)
    {
        var tag = rawPlayerTag?.Trim().ToUpperInvariant();
        if (string.IsNullOrWhiteSpace(tag))
            return new(SocialActionError.InvalidInput, ApiText.Get("social.invalid_tag"), "invalid_tag", null);

        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var requesterProfile = await db.PlayerProfiles.AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == requesterUserId, ct);
        if (requesterProfile is null)
            return new(SocialActionError.NotFound, ApiText.Get("social.profile_not_found"), "user_not_found", null);

        var targetProfile = await db.PlayerProfiles.AsNoTracking()
            .FirstOrDefaultAsync(p => p.PlayerTag.ToUpper() == tag, ct);
        if (targetProfile is null)
            return new(SocialActionError.NotFound, ApiText.Get("social.target_not_found"), "target_not_found", null);

        if (string.Equals(targetProfile.UserId, requesterUserId, StringComparison.Ordinal))
            return new(SocialActionError.InvalidInput, ApiText.Get("social.self_friend"), "self_friend", null);

        var existing = await db.Friendships.FirstOrDefaultAsync(f =>
            (f.RequesterUserId == requesterUserId && f.AddresseeUserId == targetProfile.UserId) ||
            (f.RequesterUserId == targetProfile.UserId && f.AddresseeUserId == requesterUserId), ct);

        if (existing is not null)
        {
            if (existing.Status == "accepted")
                return new(SocialActionError.Conflict, ApiText.Get("social.already_friends"), "already_friends", null);
            if (existing.Status == "pending")
                return new(SocialActionError.Conflict, ApiText.Get("social.request_pending"), "request_pending", null);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var friendship = new FriendshipEntity
        {
            Id = Guid.NewGuid().ToString("N"),
            RequesterUserId = requesterUserId,
            AddresseeUserId = targetProfile.UserId,
            Status = "pending",
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };
        db.Friendships.Add(friendship);
        await db.SaveChangesAsync(ct);

        await notificationService.SendAsync(
            targetProfile.UserId,
            "friend_request",
            ApiText.Get("social.friend_request_title"),
            ApiText.Format("social.friend_request_body", requesterProfile.DisplayName, requesterProfile.PlayerTag),
            JsonSerializer.Serialize(new
            {
                friendshipId = friendship.Id,
                requesterUserId,
                requesterDisplayName = requesterProfile.DisplayName,
                requesterPlayerTag = requesterProfile.PlayerTag
            }),
            ct);

        return new(
            SocialActionError.None,
            null,
            null,
            new FriendRequestCreatedDto(
                friendship.Id,
                targetProfile.UserId,
                targetProfile.DisplayName,
                targetProfile.PlayerTag,
                friendship.Status));
    }

    public async Task<SocialActionResult<FriendDto>> AcceptFriendRequestAsync(
        string userId,
        string friendshipId,
        CancellationToken ct = default)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var friendship = await db.Friendships.FirstOrDefaultAsync(f => f.Id == friendshipId, ct);
        if (friendship is null)
            return new(SocialActionError.NotFound, ApiText.Get("social.request_not_found"), "not_found", null);

        if (!string.Equals(friendship.AddresseeUserId, userId, StringComparison.Ordinal))
            return new(SocialActionError.Forbidden, ApiText.Get("social.only_recipient_accept"), "forbidden", null);

        if (friendship.Status == "accepted")
            return new(SocialActionError.Conflict, ApiText.Get("social.already_accepted"), "already_accepted", null);

        var now = timeProvider.GetUtcNow().UtcDateTime;
        friendship.Status = "accepted";
        friendship.UpdatedAtUtc = now;
        await db.SaveChangesAsync(ct);

        var addresseeProfile = await db.PlayerProfiles.AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId, ct);
        var requesterProfile = await db.PlayerProfiles.AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == friendship.RequesterUserId, ct);

        if (addresseeProfile is not null)
        {
            await notificationService.SendAsync(
                friendship.RequesterUserId,
                "friend_accepted",
                ApiText.Get("social.friend_accepted_title"),
                ApiText.Format("social.friend_accepted_body", addresseeProfile.DisplayName, addresseeProfile.PlayerTag),
                JsonSerializer.Serialize(new
                {
                    friendshipId = friendship.Id,
                    userId = addresseeProfile.UserId,
                    displayName = addresseeProfile.DisplayName,
                    playerTag = addresseeProfile.PlayerTag
                }),
                ct);
        }

        var presence = await presenceStore.GetPresenceAsync(friendship.RequesterUserId, ct);
        var dto = new FriendDto(
            friendship.Id,
            friendship.RequesterUserId,
            requesterProfile?.DisplayName ?? ApiText.Get("defaults.player_display_name"),
            requesterProfile?.PlayerTag ?? string.Empty,
            requesterProfile?.Mmr ?? 1000,
            presence.Status,
            presence.ActiveRoomCode);

        return new(SocialActionError.None, null, null, dto);
    }

    public async Task<FriendsOverviewResponseDto> GetFriendsAsync(string userId, CancellationToken ct = default)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var myProfile = await db.PlayerProfiles.AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId, ct);

        var rows = await db.Friendships.AsNoTracking()
            .Where(f => f.RequesterUserId == userId || f.AddresseeUserId == userId)
            .OrderByDescending(f => f.UpdatedAtUtc)
            .ToListAsync(ct);

        var peerIds = rows
            .Select(f => f.RequesterUserId == userId ? f.AddresseeUserId : f.RequesterUserId)
            .Distinct(StringComparer.Ordinal)
            .ToList();

        var profiles = await db.PlayerProfiles.AsNoTracking()
            .Where(p => peerIds.Contains(p.UserId))
            .ToDictionaryAsync(p => p.UserId, StringComparer.Ordinal, ct);

        var presences = await presenceStore.GetPresencesAsync(peerIds, ct);

        var friends = new List<FriendDto>();
        var incoming = new List<PendingFriendRequestDto>();
        var outgoing = new List<PendingFriendRequestDto>();

        foreach (var row in rows)
        {
            var peerId = row.RequesterUserId == userId ? row.AddresseeUserId : row.RequesterUserId;
            profiles.TryGetValue(peerId, out var peer);
            var displayName = peer?.DisplayName ?? ApiText.Get("defaults.player_display_name");
            var playerTag = peer?.PlayerTag ?? string.Empty;

            if (row.Status == "accepted")
            {
                var p = presences.TryGetValue(peerId, out var pres)
                    ? pres
                    : new UserPresenceDto(peerId, "offline", null);
                friends.Add(new FriendDto(
                    row.Id,
                    peerId,
                    displayName,
                    playerTag,
                    peer?.Mmr ?? 1000,
                    p.Status,
                    p.ActiveRoomCode));
            }
            else if (row.Status == "pending")
            {
                var pendingDto = new PendingFriendRequestDto(row.Id, peerId, displayName, playerTag, row.CreatedAtUtc);
                if (row.AddresseeUserId == userId) incoming.Add(pendingDto);
                else outgoing.Add(pendingDto);
            }
        }

        return new FriendsOverviewResponseDto(
            myProfile?.PlayerTag ?? string.Empty,
            friends,
            incoming,
            outgoing);
    }

    public async Task<MatchInviteEventDto> SendMatchInviteAsync(
        string senderUserId,
        string targetUserId,
        string roomCode,
        CancellationToken ct = default)
    {
        var normalizedRoom = roomCode?.Trim().ToUpperInvariant();
        if (string.IsNullOrWhiteSpace(normalizedRoom))
            throw new HubException(ApiText.Get("social.invalid_room_code"));

        var room = roomManager.GetRoom(normalizedRoom)
            ?? throw new HubException(ApiText.Get("social.room_not_found"));

        if (string.Equals(senderUserId, targetUserId, StringComparison.Ordinal))
            throw new HubException(ApiText.Get("social.self_invite"));

        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var areFriends = await db.Friendships.AsNoTracking().AnyAsync(f =>
            f.Status == "accepted" &&
            ((f.RequesterUserId == senderUserId && f.AddresseeUserId == targetUserId) ||
             (f.RequesterUserId == targetUserId && f.AddresseeUserId == senderUserId)), ct);

        if (!areFriends)
            throw new HubException(ApiText.Get("social.friends_only_invite"));

        var senderProfile = await db.PlayerProfiles.AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == senderUserId, ct);

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var invite = new MatchInviteEventDto(
            RoomCode: room.RoomCode,
            SenderUserId: senderUserId,
            SenderDisplayName: senderProfile?.DisplayName ?? ApiText.Get("defaults.player_display_name"),
            SenderPlayerTag: senderProfile?.PlayerTag ?? string.Empty,
            SentAtUtc: now);

        await presenceHub.Clients.User(targetUserId).SendAsync("MatchInviteReceived", invite, ct);

        await notificationService.SendAsync(
            targetUserId,
            "match_invite",
            ApiText.Get("social.invite_title"),
            ApiText.Format("social.invite_body", invite.SenderDisplayName, room.RoomCode),
            JsonSerializer.Serialize(new
            {
                roomCode = room.RoomCode,
                senderUserId = invite.SenderUserId,
                senderDisplayName = invite.SenderDisplayName,
                senderPlayerTag = invite.SenderPlayerTag
            }),
            ct);

        return invite;
    }

    public async Task NotifyFriendsPresenceChangedAsync(UserPresenceDto presence, CancellationToken ct = default)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var friendUserIds = await db.Friendships.AsNoTracking()
            .Where(f => f.Status == "accepted" &&
                        (f.RequesterUserId == presence.UserId || f.AddresseeUserId == presence.UserId))
            .Select(f => f.RequesterUserId == presence.UserId ? f.AddresseeUserId : f.RequesterUserId)
            .ToListAsync(ct);

        if (friendUserIds.Count == 0) return;

        var evt = new FriendPresenceChangedEventDto(presence.UserId, presence.Status, presence.ActiveRoomCode);
        await presenceHub.Clients.Users(friendUserIds).SendAsync("FriendPresenceChanged", evt, ct);
    }
}
