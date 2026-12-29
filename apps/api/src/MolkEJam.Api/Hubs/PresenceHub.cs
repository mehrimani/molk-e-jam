using System.Security.Claims;
using MolkEJam.Api.Localization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Hubs;

[Authorize]
public sealed class PresenceHub(
    RankedMatchmakingService matchmaking,
    IPresenceStore presenceStore,
    SocialService socialService) : Hub
{
    private string GetAuthenticatedUserId()
    {
        var userId = Context.UserIdentifier ?? Context.User?.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(userId))
            throw new HubException(ApiText.Get("hubs.auth_required_league"));
        return userId;
    }

    public override async Task OnConnectedAsync()
    {
        var userId = Context.UserIdentifier ?? Context.User?.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!string.IsNullOrWhiteSpace(userId))
        {
            var presence = await presenceStore.SetConnectionOnlineAsync(userId, Context.ConnectionId, Context.ConnectionAborted);
            await socialService.NotifyFriendsPresenceChangedAsync(presence, Context.ConnectionAborted);
        }
        await base.OnConnectedAsync();
    }

    public Task<RankedQueueStatusDto> JoinRankedQueue(string? tokenId = null, string? partyId = null)
    {
        var userId = GetAuthenticatedUserId();
        return matchmaking.JoinQueueAsync(userId, Context.ConnectionId, tokenId, partyId, Context.ConnectionAborted);
    }

    public Task<RankedQueueStatusDto> LeaveRankedQueue()
    {
        var userId = GetAuthenticatedUserId();
        return matchmaking.LeaveQueueAsync(userId, Context.ConnectionId, Context.ConnectionAborted);
    }

    public Task<RankedQueueStatusDto> JoinQuickMatchQueue(string? tokenId = null)
    {
        var userId = GetAuthenticatedUserId();
        return matchmaking.JoinQuickMatchQueueAsync(userId, Context.ConnectionId, tokenId, Context.ConnectionAborted);
    }

    public Task<RankedQueueStatusDto> LeaveQuickMatchQueue()
    {
        var userId = GetAuthenticatedUserId();
        return matchmaking.LeaveQuickMatchQueueAsync(userId, Context.ConnectionId, Context.ConnectionAborted);
    }

    public Task<MatchInviteEventDto> SendMatchInvite(string targetUserId, string roomCode)
    {
        var userId = GetAuthenticatedUserId();
        return socialService.SendMatchInviteAsync(userId, targetUserId, roomCode, Context.ConnectionAborted);
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        await matchmaking.HandleDisconnectAsync(Context.ConnectionId);
        var userId = Context.UserIdentifier ?? Context.User?.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!string.IsNullOrWhiteSpace(userId))
        {
            var presence = await presenceStore.RemoveConnectionAsync(userId, Context.ConnectionId);
            await socialService.NotifyFriendsPresenceChangedAsync(presence);
        }
        await base.OnDisconnectedAsync(exception);
    }
}
