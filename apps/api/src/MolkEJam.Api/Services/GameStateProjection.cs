using System.Text.Json;
using Microsoft.AspNetCore.SignalR;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;

public static class GameStateProjection
{
    public static GameState? ProjectForPlayer(GameState? liveState, string? viewerPlayerId)
    {
        if (liveState is null) return null;
        var json = JsonSerializer.Serialize(liveState);
        var clone = JsonSerializer.Deserialize<GameState>(json);
        if (clone is null) return null;

        // Never expose shuffled deck order to any client
        clone.ChanceDeck = [];
        clone.ChestDeck = [];

        // PeekModal is only visible to the peeking (current) player
        if (clone.PeekModal is not null)
        {
            var peekerId = liveState.Players.Count > 0 ? GameEngine.CurrentPlayer(liveState).Id : null;
            if (string.IsNullOrWhiteSpace(viewerPlayerId) ||
                !string.Equals(viewerPlayerId, peekerId, StringComparison.Ordinal))
            {
                clone.PeekModal = null;
            }
        }

        return clone;
    }

    public static GameState? ProjectForPublicOrSpectator(GameState? liveState) =>
        ProjectForPlayer(liveState, viewerPlayerId: null);

    public static async Task BroadcastStateAsync(IHubClients<IClientProxy> clients, GameRoom room, CancellationToken ct = default)
    {
        if (room.State is null) return;

        if (room.State.PeekModal is null)
        {
            var projected = ProjectForPublicOrSpectator(room.State);
            await clients.Group(room.RoomCode).SendAsync("StateUpdated", projected, ct);
            return;
        }

        var peekerId = room.State.Players.Count > 0 ? GameEngine.CurrentPlayer(room.State).Id : null;
        var peekerConnId = peekerId is not null
            ? room.Members.FirstOrDefault(m => string.Equals(m.PlayerId, peekerId, StringComparison.Ordinal))?.ConnectionId
            : null;

        var redacted = ProjectForPublicOrSpectator(room.State);
        if (!string.IsNullOrWhiteSpace(peekerConnId))
        {
            var peekerView = ProjectForPlayer(room.State, peekerId);
            await clients.Client(peekerConnId).SendAsync("StateUpdated", peekerView, ct);
            await clients.GroupExcept(room.RoomCode, peekerConnId).SendAsync("StateUpdated", redacted, ct);
        }
        else
        {
            await clients.Group(room.RoomCode).SendAsync("StateUpdated", redacted, ct);
        }
    }
}
