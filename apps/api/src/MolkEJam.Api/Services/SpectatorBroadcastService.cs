using System.Text.Json;
using Microsoft.AspNetCore.SignalR;
using MolkEJam.Api.Hubs;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;

public sealed class SpectatorBroadcastService(
    IHubContext<GameHub> hubContext,
    TimeProvider timeProvider)
{
    public static readonly TimeSpan SpectatorDelay = TimeSpan.FromSeconds(5);

    public static string SpectatorGroup(string roomCode) => $"spectators:{roomCode.Trim().ToUpperInvariant()}";

    public static GameState? RedactState(GameState? liveState) =>
        GameStateProjection.ProjectForPublicOrSpectator(liveState);

    public void ScheduleSpectatorState(GameRoom room, GameState? liveState)
    {
        if (liveState is null || room.SpectatorConnectionIds.IsEmpty) return;

        var redacted = RedactState(liveState);
        if (redacted is null) return;

        var groupName = SpectatorGroup(room.RoomCode);
        ITimer? timer = null;
        timer = timeProvider.CreateTimer(
            _ =>
            {
                try
                {
                    timer?.Dispose();
                }
                catch
                {
                    // Ignore disposal errors
                }
                _ = SendRedactedAsync(groupName, redacted);
            },
            null,
            SpectatorDelay,
            Timeout.InfiniteTimeSpan);
    }

    private async Task SendRedactedAsync(string groupName, GameState redactedState)
    {
        try
        {
            await hubContext.Clients.Group(groupName).SendAsync("StateUpdated", redactedState);
        }
        catch
        {
            // Non-fatal spectator broadcast error
        }
    }
}
