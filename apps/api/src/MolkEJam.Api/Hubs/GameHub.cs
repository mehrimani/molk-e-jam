using Microsoft.AspNetCore.SignalR;
using MolkEJam.Api.Services;
using MolkEJam.Engine;

namespace MolkEJam.Api.Hubs;

public sealed class GameHub(RoomManager rooms) : Hub
{
    public async Task<object> CreateRoom(string playerName, string tokenId, string mode = "advanced", bool isPublic = true)
    {
        var room = rooms.CreateRoom(playerName, tokenId, mode, isPublic, Context.ConnectionId);
        await Groups.AddToGroupAsync(Context.ConnectionId, room.RoomCode);
        return new { roomCode = room.RoomCode, playerId = "p1", members = room.Members };
    }

    public async Task<object> JoinRoom(string roomCode, string playerName, string tokenId)
    {
        var room = rooms.GetRoom(roomCode) ?? throw new HubException("اتاق مورد نظر پیدا نشد.");
        await room.Gate.WaitAsync();
        try
        {
            // Check reconnect by player name
            var existing = room.Members.FirstOrDefault(m => m.Name == playerName && m.ConnectionId is null);
            if (existing is not null)
            {
                existing.ConnectionId = Context.ConnectionId;
                existing.DisconnectedAtUtc = null;
                existing.BotTakeoverActive = false;
                var sp = room.State?.Players.FirstOrDefault(p => p.Id == existing.PlayerId);
                if (sp is not null) { sp.Connected = true; sp.IsAI = false; }
                await Groups.AddToGroupAsync(Context.ConnectionId, room.RoomCode);
                if (room.State is not null)
                    await Clients.Group(room.RoomCode).SendAsync("StateUpdated", room.State);
                return new { roomCode = room.RoomCode, playerId = existing.PlayerId, reconnected = true, members = room.Members, state = room.State };
            }

            if (room.Started || room.Members.Count >= 6)
                throw new HubException("اتاق پر شده یا بازی آغاز شده است.");

            var chosenToken = room.Members.Any(m => m.TokenId == tokenId)
                ? GameDataLoader.Tokens.First(t => room.Members.All(m => m.TokenId != t.Id)).Id
                : tokenId;

            var member = new RoomMember
            {
                PlayerId = $"p{room.Members.Count + 1}",
                Name = playerName,
                TokenId = chosenToken,
                ConnectionId = Context.ConnectionId
            };
            room.Members.Add(member);
            await Groups.AddToGroupAsync(Context.ConnectionId, room.RoomCode);
            await Clients.Group(room.RoomCode).SendAsync("LobbyUpdated", room.Members);
            return new { roomCode = room.RoomCode, playerId = member.PlayerId, reconnected = false, members = room.Members };
        }
        finally
        {
            room.Gate.Release();
        }
    }

    public async Task StartMatch(string roomCode, int fillWithBotsTo = 0)
    {
        var room = rooms.GetRoom(roomCode) ?? throw new HubException("اتاق پیدا نشد.");
        await room.Gate.WaitAsync();
        try
        {
            if (room.Started) return;
            while (room.Members.Count < Math.Clamp(fillWithBotsTo, 2, 6))
            {
                var nextToken = GameDataLoader.Tokens.First(t => room.Members.All(m => m.TokenId != t.Id)).Id;
                room.Members.Add(new RoomMember
                {
                    PlayerId = $"p{room.Members.Count + 1}",
                    Name = $"پهلوان بات {room.Members.Count + 1}",
                    TokenId = nextToken,
                    IsAI = true
                });
            }

            var setups = room.Members.Select(m => new PlayerSetupInput(m.PlayerId, m.Name, m.TokenId, m.IsAI)).ToList();
            room.State = GameEngine.CreateGame(setups, room.Mode);
            room.Started = true;
            await rooms.PersistRoomAsync(room);
            await Clients.Group(room.RoomCode).SendAsync("StateUpdated", room.State);
        }
        finally
        {
            room.Gate.Release();
        }
    }

    public async Task SendIntent(string roomCode, PlayerIntentDto intent)
    {
        var room = rooms.GetRoom(roomCode) ?? throw new HubException("اتاق پیدا نشد.");
        await room.Gate.WaitAsync();
        try
        {
            if (room.State is null) return;
            if (GameEngine.Dispatch(room.State, intent))
            {
                await rooms.PersistRoomAsync(room);
                await Clients.Group(room.RoomCode).SendAsync("StateUpdated", room.State);
            }
        }
        finally
        {
            room.Gate.Release();
        }
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        var (room, member) = rooms.MarkDisconnected(Context.ConnectionId);
        if (room is not null && member is not null && room.State is not null)
        {
            await Clients.Group(room.RoomCode).SendAsync("PlayerDisconnected", new { member.PlayerId, member.Name, botTakeoverSeconds = 60 });
        }
        await base.OnDisconnectedAsync(exception);
    }
}
