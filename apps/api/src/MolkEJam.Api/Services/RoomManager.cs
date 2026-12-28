using System.Collections.Concurrent;
using System.Text.Json;
using Microsoft.AspNetCore.SignalR;
using MolkEJam.Api.Data;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;

public sealed class RoomMember
{
    public string PlayerId { get; set; } = string.Empty;
    public string? UserId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string TokenId { get; set; } = "gorz";
    public string? ConnectionId { get; set; }
    public bool IsAI { get; set; }
    public bool BotTakeoverActive { get; set; }
    public DateTime? DisconnectedAtUtc { get; set; }
}

public sealed class GameRoom
{
    public string RoomCode { get; init; } = string.Empty;
    public string HostName { get; init; } = string.Empty;
    public string Mode { get; init; } = "advanced";
    public bool IsPublic { get; init; } = true;
    public bool Started { get; set; }
    public bool HistoryRecorded { get; set; }
    public List<RoomMember> Members { get; } = [];
    public GameState? State { get; set; }
    public SemaphoreSlim Gate { get; } = new(1, 1);
}

public sealed class RoomManager(IServiceScopeFactory scopeFactory)
{
    private readonly ConcurrentDictionary<string, GameRoom> _rooms = new();

    public GameRoom CreateRoom(string hostName, string tokenId, string mode, bool isPublic, string connectionId, string userId)
    {
        var code = GenerateCode();
        var room = new GameRoom
        {
            RoomCode = code,
            HostName = hostName,
            Mode = mode,
            IsPublic = isPublic
        };
        room.Members.Add(new RoomMember
        {
            PlayerId = "p1",
            UserId = userId,
            Name = hostName,
            TokenId = tokenId,
            ConnectionId = connectionId
        });
        _rooms[code] = room;
        _ = PersistRoomAsync(room);
        return room;
    }

    public GameRoom? GetRoom(string roomCode) =>
        _rooms.TryGetValue(roomCode.Trim().ToUpperInvariant(), out var room) ? room : null;

    public IReadOnlyList<object> ListPublicRooms() =>
        _rooms.Values
            .Where(r => r.IsPublic && !r.Started && r.Members.Count < 6)
            .Select(r => new
            {
                roomCode = r.RoomCode,
                hostName = r.HostName,
                mode = r.Mode,
                playerCount = r.Members.Count,
                maxPlayers = 6,
                started = r.Started,
                isPublic = r.IsPublic
            })
            .Cast<object>()
            .ToList();

    public async Task PersistRoomAsync(GameRoom room)
    {
        try
        {
            using var scope = scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var json = room.State is not null ? JsonSerializer.Serialize(room.State) : "{}";
            var existing = await db.Rooms.FindAsync(room.RoomCode);
            if (existing is null)
            {
                db.Rooms.Add(new RoomSnapshotEntity
                {
                    RoomCode = room.RoomCode,
                    HostName = room.HostName,
                    Mode = room.Mode,
                    IsPublic = room.IsPublic,
                    Started = room.Started,
                    StateJson = json,
                    UpdatedAtUtc = DateTime.UtcNow
                });
            }
            else
            {
                existing.Started = room.Started;
                existing.StateJson = json;
                existing.UpdatedAtUtc = DateTime.UtcNow;
            }

            if (room.State?.Phase == "game_over" && room.State.Winner is not null && !room.HistoryRecorded)
            {
                room.HistoryRecorded = true;
                var winnerName = room.State.Players.FirstOrDefault(p => p.Id == room.State.Winner.PlayerId)?.Name ?? "نامشخص";
                db.MatchHistory.Add(new MatchHistoryEntity
                {
                    RoomCode = room.RoomCode,
                    WinnerName = winnerName,
                    Reason = room.State.Winner.Reason,
                    CyclesPlayed = room.State.Cycle,
                    CompletedAtUtc = DateTime.UtcNow
                });
            }

            await db.SaveChangesAsync();
        }
        catch
        {
            // Non-fatal persistence error during live turn
        }
    }

    public (GameRoom? Room, RoomMember? Member) MarkDisconnected(string connectionId)
    {
        foreach (var room in _rooms.Values)
        {
            var member = room.Members.FirstOrDefault(m => m.ConnectionId == connectionId);
            if (member is not null)
            {
                member.ConnectionId = null;
                member.DisconnectedAtUtc = DateTime.UtcNow;
                var statePlayer = room.State?.Players.FirstOrDefault(p => p.Id == member.PlayerId);
                if (statePlayer is not null) statePlayer.Connected = false;
                return (room, member);
            }
        }
        return (null, null);
    }

    public IEnumerable<GameRoom> AllRooms => _rooms.Values;

    private static string GenerateCode()
    {
        const string chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        return new string(Enumerable.Range(0, 6).Select(_ => chars[Random.Shared.Next(chars.Length)]).ToArray());
    }
}

public sealed class DisconnectBotMonitor(RoomManager roomManager, IHubContext<Hubs.GameHub> hubContext) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            await Task.Delay(TimeSpan.FromSeconds(10), stoppingToken);
            foreach (var room in roomManager.AllRooms)
            {
                if (!room.Started || room.State is null || room.State.Phase == "game_over") continue;
                await room.Gate.WaitAsync(stoppingToken);
                try
                {
                    var changed = false;
                    foreach (var member in room.Members)
                    {
                        if (member.ConnectionId is null && !member.IsAI && !member.BotTakeoverActive &&
                            member.DisconnectedAtUtc.HasValue &&
                            DateTime.UtcNow - member.DisconnectedAtUtc.Value > TimeSpan.FromSeconds(60))
                        {
                            member.BotTakeoverActive = true;
                            var sp = room.State.Players.FirstOrDefault(p => p.Id == member.PlayerId);
                            if (sp is not null) sp.IsAI = true;
                            changed = true;
                        }
                    }

                    var current = GameEngine.CurrentPlayer(room.State);
                    if (current.IsAI && GameEngine.StepBot(room.State))
                        changed = true;

                    if (changed)
                    {
                        await roomManager.PersistRoomAsync(room);
                        await hubContext.Clients.Group(room.RoomCode).SendAsync("StateUpdated", room.State, stoppingToken);
                    }
                }
                finally
                {
                    room.Gate.Release();
                }
            }
        }
    }
}
