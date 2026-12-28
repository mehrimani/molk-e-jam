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
    public PlayerCosmeticLoadout Cosmetics { get; set; } = new();
    public string? ConnectionId { get; set; }
    public bool IsAI { get; set; }
    public bool IsGuestHero { get; set; }
    public bool BotTakeoverActive { get; set; }
    public bool Abandoned { get; set; }
    public bool LeaverPenaltyApplied { get; set; }
    public int ConsecutiveTimeouts { get; set; }
    public DateTime? DisconnectedAtUtc { get; set; }
}

public sealed class GameRoom
{
    public Guid MatchId { get; set; }
    public string RoomCode { get; init; } = string.Empty;
    public string HostName { get; init; } = string.Empty;
    public string Mode { get; init; } = "advanced";
    public bool IsPublic { get; init; } = true;
    public bool IsRanked { get; init; }
    public int? CampaignChapter { get; init; }
    public string? CampaignUserId { get; init; }
    public string? LiveEventId { get; init; }
    public bool Started { get; set; }
    public bool Settled { get; set; }
    public bool HistoryRecorded { get; set; }
    public long TimerVersion { get; set; }
    public ITimer? ActiveTurnTimer { get; set; }
    public TurnTimerEventDto? CurrentTurnTimer { get; set; }
    public List<RoomMember> Members { get; } = [];
    public ConcurrentDictionary<string, string> SpectatorConnectionIds { get; } = new(StringComparer.Ordinal);
    public GameState? State { get; set; }
    public SemaphoreSlim Gate { get; } = new(1, 1);
}

public sealed class RoomManager(IServiceScopeFactory scopeFactory, TimeProvider timeProvider)
{
    private readonly ConcurrentDictionary<string, GameRoom> _rooms = new();

    public GameRoom CreateRoom(string hostName, string tokenId, string mode, bool isPublic, string connectionId, string userId, PlayerCosmeticLoadout? cosmetics = null)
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
            Cosmetics = cosmetics ?? new PlayerCosmeticLoadout { TokenMotif = tokenId },
            ConnectionId = connectionId
        });
        _rooms[code] = room;
        _ = PersistRoomAsync(room);
        return room;
    }

    public GameRoom CreateRankedRoom(IReadOnlyList<(string UserId, string DisplayName, string TokenId)> players)
    {
        if (players.Count != 4)
            throw new ArgumentException("لیگِ شاهنشاهی منحصراً ۴ نفره است.");

        var code = GenerateCode();
        var room = new GameRoom
        {
            MatchId = Guid.NewGuid(),
            RoomCode = code,
            HostName = players[0].DisplayName,
            Mode = "advanced",
            IsPublic = false,
            IsRanked = true,
            Started = true
        };

        var usedTokens = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        for (var i = 0; i < players.Count; i++)
        {
            var (userId, displayName, requestedToken) = players[i];
            var chosenToken = !string.IsNullOrWhiteSpace(requestedToken) &&
                              GameDataLoader.Tokens.Any(t => t.Id == requestedToken) &&
                              usedTokens.Add(requestedToken)
                ? requestedToken
                : GameDataLoader.Tokens.First(t => usedTokens.Add(t.Id)).Id;

            room.Members.Add(new RoomMember
            {
                PlayerId = $"p{i + 1}",
                UserId = userId,
                Name = displayName,
                TokenId = chosenToken,
                Cosmetics = ResolvePublicCosmeticsSync(userId, chosenToken),
                IsAI = false
            });
        }

        var setups = room.Members.Select(m => new PlayerSetupInput(m.PlayerId, m.Name, m.TokenId, IsAI: false, Cosmetics: m.Cosmetics)).ToList();
        room.State = GameEngine.CreateGame(setups, "advanced", ruleset: new RulesetFlags { IsRanked = true });

        _rooms[code] = room;
        _ = PersistRoomAsync(room);
        return room;
    }

    public GameRoom CreateQuickMatchRoom(IReadOnlyList<(string UserId, string DisplayName, string TokenId)> players)
    {
        if (players.Count < 2 || players.Count > 4)
            throw new ArgumentException("نبردِ سریع بین ۲ تا ۴ پهلوان برگزار می‌شود.");

        var code = GenerateCode();
        var room = new GameRoom
        {
            MatchId = Guid.NewGuid(),
            RoomCode = code,
            HostName = players[0].DisplayName,
            Mode = "advanced",
            IsPublic = true,
            IsRanked = false,
            Started = true
        };

        var usedTokens = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        for (var i = 0; i < players.Count; i++)
        {
            var (userId, displayName, requestedToken) = players[i];
            var chosenToken = !string.IsNullOrWhiteSpace(requestedToken) &&
                              GameDataLoader.Tokens.Any(t => t.Id == requestedToken) &&
                              usedTokens.Add(requestedToken)
                ? requestedToken
                : GameDataLoader.Tokens.First(t => usedTokens.Add(t.Id)).Id;

            room.Members.Add(new RoomMember
            {
                PlayerId = $"p{i + 1}",
                UserId = userId,
                Name = displayName,
                TokenId = chosenToken,
                Cosmetics = ResolvePublicCosmeticsSync(userId, chosenToken),
                IsAI = false
            });
        }

        var setups = room.Members.Select(m => new PlayerSetupInput(m.PlayerId, m.Name, m.TokenId, IsAI: false, Cosmetics: m.Cosmetics)).ToList();
        room.State = GameEngine.CreateGame(setups, "advanced");

        _rooms[code] = room;
        _ = PersistRoomAsync(room);
        return room;
    }

    public async Task<GameRoom> CreateCampaignRoomAsync(int chapter, string userId, string playerName, string tokenId)
    {
        var code = GenerateCode();
        var state = GameEngine.CreateCampaignGame(chapter, playerName, tokenId);
        var room = new GameRoom
        {
            MatchId = Guid.NewGuid(),
            RoomCode = code,
            HostName = playerName,
            Mode = "advanced",
            IsPublic = false,
            CampaignChapter = chapter,
            CampaignUserId = userId,
            Started = true,
            State = state
        };

        foreach (var player in state.Players)
        {
            var cosmetics = player.IsAI
                ? new PlayerCosmeticLoadout { TokenMotif = player.TokenId }
                : ResolvePublicCosmeticsSync(userId, player.TokenId);
            player.Cosmetics = cosmetics;
            room.Members.Add(new RoomMember
            {
                PlayerId = player.Id,
                UserId = player.IsAI ? null : userId,
                Name = player.Name,
                TokenId = player.TokenId,
                Cosmetics = cosmetics,
                IsAI = player.IsAI
            });
        }

        _rooms[code] = room;
        await PersistRoomAsync(room);
        return room;
    }

    public async Task<GameRoom> CreateEventRoomAsync(
        string eventId,
        EventModifier modifier,
        string userId,
        string playerName,
        string tokenId)
    {
        var code = GenerateCode();
        var chosenHumanToken = GameDataLoader.Tokens.Any(t => t.Id == tokenId)
            ? tokenId
            : GameDataLoader.Tokens[0].Id;

        var botToken = GameDataLoader.Tokens.First(t => !string.Equals(t.Id, chosenHumanToken, StringComparison.OrdinalIgnoreCase)).Id;
        var setups = new List<PlayerSetupInput>
        {
            new("p1", string.IsNullOrWhiteSpace(playerName) ? "پهلوان" : playerName, chosenHumanToken, IsAI: false, AiDifficulty: "normal"),
            new("p2", "نگهبانِ رویداد", botToken, IsAI: true, AiDifficulty: "normal")
        };

        var state = GameEngine.CreateGame(
            setups,
            "advanced",
            ruleset: new RulesetFlags
            {
                IsRanked = false,
                EventModifier = modifier
            });

        var room = new GameRoom
        {
            MatchId = Guid.NewGuid(),
            RoomCode = code,
            HostName = playerName,
            Mode = "advanced",
            IsPublic = false,
            LiveEventId = eventId,
            Started = true,
            State = state
        };

        foreach (var player in state.Players)
        {
            var cosmetics = player.IsAI
                ? new PlayerCosmeticLoadout { TokenMotif = player.TokenId }
                : ResolvePublicCosmeticsSync(userId, player.TokenId);
            player.Cosmetics = cosmetics;
            room.Members.Add(new RoomMember
            {
                PlayerId = player.Id,
                UserId = player.IsAI ? null : userId,
                Name = player.Name,
                TokenId = player.TokenId,
                Cosmetics = cosmetics,
                IsAI = player.IsAI
            });
        }

        _rooms[code] = room;
        await PersistRoomAsync(room);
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
            var now = timeProvider.GetUtcNow().UtcDateTime;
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
                    UpdatedAtUtc = now
                });
            }
            else
            {
                existing.Started = room.Started;
                existing.StateJson = json;
                existing.UpdatedAtUtc = now;
            }

            await db.SaveChangesAsync();
        }
        catch
        {
            // Non-fatal persistence error during live turn
        }
    }

    public async Task<(GameRoom? Room, RoomMember? Member)> MarkDisconnectedAsync(string connectionId, CancellationToken ct = default)
    {
        foreach (var room in _rooms.Values)
        {
            await room.Gate.WaitAsync(ct);
            try
            {
                var member = room.Members.FirstOrDefault(m => m.ConnectionId == connectionId);
                if (member is not null)
                {
                    member.ConnectionId = null;
                    member.DisconnectedAtUtc = timeProvider.GetUtcNow().UtcDateTime;
                    var statePlayer = room.State?.Players.FirstOrDefault(p => p.Id == member.PlayerId);
                    if (statePlayer is not null) statePlayer.Connected = false;
                    return (room, member);
                }
            }
            finally
            {
                room.Gate.Release();
            }
        }
        return (null, null);
    }

    public void RemoveSpectatorConnection(string connectionId)
    {
        foreach (var room in _rooms.Values)
        {
            room.SpectatorConnectionIds.TryRemove(connectionId, out _);
        }
    }

    public IEnumerable<GameRoom> AllRooms => _rooms.Values;

    private PlayerCosmeticLoadout ResolvePublicCosmeticsSync(string? userId, string tokenId)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return new PlayerCosmeticLoadout { TokenMotif = tokenId };
        try
        {
            using var scope = scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var profile = db.PlayerProfiles
                .Where(p => p.UserId == userId)
                .Select(p => new { p.EquippedDiceId, p.EquippedFrameId })
                .FirstOrDefault();

            return new PlayerCosmeticLoadout
            {
                DiceSkinId = string.IsNullOrWhiteSpace(profile?.EquippedDiceId) ? TreasuryDefaults.DiceId : profile.EquippedDiceId,
                FrameId = string.IsNullOrWhiteSpace(profile?.EquippedFrameId) ? TreasuryDefaults.FrameId : profile.EquippedFrameId,
                TokenMotif = tokenId
            };
        }
        catch
        {
            return new PlayerCosmeticLoadout { TokenMotif = tokenId };
        }
    }

    private static string GenerateCode()
    {
        const string chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        return new string(Enumerable.Range(0, 6).Select(_ => chars[Random.Shared.Next(chars.Length)]).ToArray());
    }
}

public sealed class DisconnectBotMonitor(
    RoomManager roomManager,
    IHubContext<Hubs.GameHub> hubContext,
    TurnTimerService turnTimers,
    IMatchSettlementService settlementService,
    SpectatorBroadcastService spectatorBroadcast,
    TimeProvider timeProvider) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await Task.Delay(TimeSpan.FromSeconds(5), timeProvider, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }

            var now = timeProvider.GetUtcNow().UtcDateTime;
            foreach (var room in roomManager.AllRooms)
            {
                if (!room.Started || room.State is null || room.State.Phase == "game_over") continue;
                await room.Gate.WaitAsync(stoppingToken);
                try
                {
                    if (!room.Started || room.State is null || room.State.Phase == "game_over") continue;

                    var changed = false;
                    var newlyTakenOver = new List<RoomMember>();

                    foreach (var member in room.Members)
                    {
                        if (member.ConnectionId is null && !member.IsAI && !member.BotTakeoverActive &&
                            member.DisconnectedAtUtc.HasValue &&
                            now - member.DisconnectedAtUtc.Value >= TurnTimerPolicy.DisconnectTakeoverDuration)
                        {
                            member.BotTakeoverActive = true;
                            var sp = room.State.Players.FirstOrDefault(p => p.Id == member.PlayerId);
                            if (sp is not null)
                            {
                                sp.IsAI = true;
                                sp.BotTakeover = true;
                            }
                            newlyTakenOver.Add(member);
                            changed = true;
                        }
                    }

                    var actingId = TurnTimerPolicy.GetActingPlayerId(room.State);
                    var actingPlayer = room.State.Players.FirstOrDefault(p => p.Id == actingId);
                    var botStepped = false;
                    if (actingPlayer is not null && actingPlayer.IsAI && GameEngine.StepBot(room.State))
                    {
                        changed = true;
                        botStepped = true;
                    }

                    foreach (var member in newlyTakenOver)
                    {
                        await hubContext.Clients.Group(room.RoomCode).SendAsync("BotTakeoverActivated", new
                        {
                            roomCode = room.RoomCode,
                            playerId = member.PlayerId,
                            name = member.Name,
                            reason = "disconnect_timeout"
                        }, stoppingToken);
                    }

                    if (changed)
                    {
                        await roomManager.PersistRoomAsync(room);
                        await GameStateProjection.BroadcastStateAsync(hubContext.Clients, room, stoppingToken);
                        spectatorBroadcast.ScheduleSpectatorState(room, room.State);

                        if (room.State.Phase == "game_over")
                        {
                            turnTimers.CancelTimer(room);
                            await settlementService.SettleIfGameOverAsync(room, stoppingToken);
                        }
                        else if (botStepped || newlyTakenOver.Count > 0)
                        {
                            await turnTimers.ScheduleAndBroadcastAsync(room, stoppingToken);
                        }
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
