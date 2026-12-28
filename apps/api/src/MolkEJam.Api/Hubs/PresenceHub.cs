using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Hubs;

[Authorize]
public sealed class PresenceHub(RankedMatchmakingService matchmaking) : Hub
{
    private string GetAuthenticatedUserId()
    {
        var userId = Context.UserIdentifier ?? Context.User?.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(userId))
            throw new HubException("احراز هویت معتبر برای ورود به صف لیگ الزامی است.");
        return userId;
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

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        await matchmaking.HandleDisconnectAsync(Context.ConnectionId);
        await base.OnDisconnectedAsync(exception);
    }
}
