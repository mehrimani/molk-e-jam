using System.Collections.Concurrent;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Api.Localization;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;

public sealed class RoomManager(
    IServiceScopeFactory scopeFactory,
    TimeProvider timeProvider,
    ILogger<RoomManager> logger,
    MolkEJamMetrics metrics)
{
    private readonly ConcurrentDictionary<string, GameRoom> _rooms = new(StringComparer.OrdinalIgnoreCase);
    private volatile bool _acceptingNewRooms = true;

    public int ActiveRoomCount => _rooms.Count;
    public bool IsAcceptingNewRooms => _acceptingNewRooms;

    public void StopAcceptingNewRooms() => _acceptingNewRooms = false;

    public GameRoom CreateRoom(string hostName, string tokenId, string mode, bool isPublic, string connectionId, string userId, PlayerCosmeticLoadout? cosmetics = null)
    {
        EnsureAcceptingNewRooms();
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
        QueuePersistRoom(room);
        return room;
    }

    public GameRoom CreateRankedRoom(IReadOnlyList<(string UserId, string DisplayName, string TokenId)> players)
    {
        EnsureAcceptingNewRooms();
        if (players.Count != 4)
            throw new ArgumentException(ApiText.Get("rooms.ranked_must_be_4"));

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
        QueuePersistRoom(room);
        return room;
    }

    public GameRoom CreateQuickMatchRoom(IReadOnlyList<(string UserId, string DisplayName, string TokenId)> players)
    {
        EnsureAcceptingNewRooms();
        if (players.Count < 2 || players.Count > 4)
            throw new ArgumentException(ApiText.Get("rooms.quick_match_range"));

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
        QueuePersistRoom(room);
        return room;
    }

    public async Task<GameRoom> CreateCampaignRoomAsync(int chapter, string userId, string playerName, string tokenId)
    {
        EnsureAcceptingNewRooms();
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
        EnsureAcceptingNewRooms();
        var code = GenerateCode();
        var chosenHumanToken = GameDataLoader.Tokens.Any(t => t.Id == tokenId)
            ? tokenId
            : GameDataLoader.Tokens[0].Id;

        var botToken = GameDataLoader.Tokens.First(t => !string.Equals(t.Id, chosenHumanToken, StringComparison.OrdinalIgnoreCase)).Id;
        var setups = new List<PlayerSetupInput>
        {
            new("p1", string.IsNullOrWhiteSpace(playerName) ? ApiText.Get("defaults.player_display_name") : playerName, chosenHumanToken, IsAI: false, AiDifficulty: "normal"),
            new("p2", ApiText.Get("defaults.event_guardian"), botToken, IsAI: true, AiDifficulty: "normal")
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

    public GameRoom? GetRoom(string roomCode)
    {
        if (!_rooms.TryGetValue(roomCode.Trim().ToUpperInvariant(), out var room))
            return null;
        room.LastActivityUtc = timeProvider.GetUtcNow().UtcDateTime;
        return room;
    }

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

    private void QueuePersistRoom(GameRoom room)
    {
        _ = PersistRoomSafeAsync(room);
    }

    private async Task PersistRoomSafeAsync(GameRoom room)
    {
        try
        {
            await PersistRoomAsync(room);
        }
        catch (Exception ex)
        {
            metrics.RecordRoomPersistFailure();
            logger.LogError(ex, "Background room persistence failed for room {RoomCode}", room.RoomCode);
        }
    }

    public async Task PersistRoomAsync(GameRoom room, CancellationToken ct = default)
    {
        try
        {
            using var scope = scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var stateJson = room.State is not null ? JsonSerializer.Serialize(room.State) : "{}";
            var membersJson = JsonSerializer.Serialize(room.Members);
            var existing = await db.Rooms.FindAsync([room.RoomCode], ct);
            var now = timeProvider.GetUtcNow().UtcDateTime;
            room.LastActivityUtc = now;

            if (existing is null)
            {
                db.Rooms.Add(new RoomSnapshotEntity
                {
                    RoomCode = room.RoomCode,
                    MatchId = room.MatchId,
                    HostName = room.HostName,
                    Mode = room.Mode,
                    IsPublic = room.IsPublic,
                    IsRanked = room.IsRanked,
                    CampaignChapter = room.CampaignChapter,
                    CampaignUserId = room.CampaignUserId,
                    LiveEventId = room.LiveEventId,
                    Started = room.Started,
                    Settled = room.Settled,
                    MembersJson = membersJson,
                    StateJson = stateJson,
                    UpdatedAtUtc = now
                });
            }
            else
            {
                existing.MatchId = room.MatchId;
                existing.IsRanked = room.IsRanked;
                existing.CampaignChapter = room.CampaignChapter;
                existing.CampaignUserId = room.CampaignUserId;
                existing.LiveEventId = room.LiveEventId;
                existing.Started = room.Started;
                existing.Settled = room.Settled;
                existing.MembersJson = membersJson;
                existing.StateJson = stateJson;
                existing.UpdatedAtUtc = now;
            }

            await db.SaveChangesAsync(ct);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            // Shutdown/cancellation requested while persisting snapshot
        }
        catch (ObjectDisposedException)
        {
            // Service provider disposed during test host teardown
        }
        catch (Exception ex)
        {
            metrics.RecordRoomPersistFailure();
            TryLogError(logger, ex, "Failed to persist snapshot for room {RoomCode}", room.RoomCode);
        }
    }

    private static void TryLogError(ILogger logger, Exception ex, string message, params object?[] args)
    {
        try
        {
            logger.LogError(ex, message, args);
        }
        catch (ObjectDisposedException) { }
        catch (AggregateException) { }
    }

    public async Task<int> FlushAllActiveRoomsAsync(CancellationToken ct = default)
    {
        var flushed = 0;
        foreach (var room in _rooms.Values)
        {
            if (room.Settled) continue;
            await room.Gate.WaitAsync(ct);
            try
            {
                await PersistRoomAsync(room, ct);
                flushed++;
            }
            finally
            {
                room.Gate.Release();
            }
        }
        if (flushed > 0)
        {
            logger.LogInformation("Flushed {Count} active room snapshots during shutdown.", flushed);
        }
        return flushed;
    }

    public async Task<int> RestoreActiveRoomsAsync(CancellationToken ct = default)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var snapshots = await db.Rooms
            .AsNoTracking()
            .Where(r => r.Started && !r.Settled)
            .ToListAsync(ct);

        var restored = 0;
        var now = timeProvider.GetUtcNow().UtcDateTime;
        foreach (var snap in snapshots)
        {
            if (_rooms.ContainsKey(snap.RoomCode) || string.IsNullOrWhiteSpace(snap.StateJson) || snap.StateJson == "{}")
                continue;

            try
            {
                var state = JsonSerializer.Deserialize<GameState>(snap.StateJson);
                if (state is null || state.Phase == "game_over")
                    continue;

                var members = !string.IsNullOrWhiteSpace(snap.MembersJson)
                    ? JsonSerializer.Deserialize<List<RoomMember>>(snap.MembersJson) ?? []
                    : [];

                var room = new GameRoom
                {
                    MatchId = snap.MatchId == Guid.Empty ? Guid.NewGuid() : snap.MatchId,
                    RoomCode = snap.RoomCode,
                    HostName = snap.HostName,
                    Mode = snap.Mode,
                    IsPublic = snap.IsPublic,
                    IsRanked = snap.IsRanked,
                    CampaignChapter = snap.CampaignChapter,
                    CampaignUserId = snap.CampaignUserId,
                    LiveEventId = snap.LiveEventId,
                    Started = snap.Started,
                    Settled = snap.Settled,
                    State = state,
                    LastActivityUtc = now
                };

                foreach (var member in members)
                {
                    member.ConnectionId = null;
                    if (!member.IsAI)
                    {
                        member.DisconnectedAtUtc = now;
                    }
                    room.Members.Add(member);
                }

                foreach (var sp in state.Players)
                {
                    if (!sp.IsAI) sp.Connected = false;
                }

                if (_rooms.TryAdd(room.RoomCode, room))
                {
                    restored++;
                }
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Failed to restore room snapshot {RoomCode}", snap.RoomCode);
            }
        }

        if (restored > 0)
        {
            logger.LogInformation("Restored {Count} active rooms from persisted snapshots.", restored);
        }

        return restored;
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
                .AsNoTracking()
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
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Failed to resolve cosmetics for user {UserId}; using defaults.", userId);
            return new PlayerCosmeticLoadout { TokenMotif = tokenId };
        }
    }

    private void EnsureAcceptingNewRooms()
    {
        if (!_acceptingNewRooms)
        {
            throw new InvalidOperationException("Server is shutting down and not accepting new rooms.");
        }
    }

    private static string GenerateCode()
    {
        const string chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        return new string(Enumerable.Range(0, 6).Select(_ => chars[Random.Shared.Next(chars.Length)]).ToArray());
    }

    public int PruneStaleRooms(DateTime nowUtc, TimeSpan settledTtl, TimeSpan idleLobbyTtl)
    {
        var removed = 0;
        foreach (var (code, room) in _rooms)
        {
            if (!room.Gate.Wait(0))
                continue;

            try
            {
                var isSettledExpired = room.Settled && (nowUtc - room.LastActivityUtc) >= settledTtl;
                var hasActiveConnections = room.Members.Any(m => m.ConnectionId is not null) || !room.SpectatorConnectionIds.IsEmpty;
                var isIdleLobbyExpired = !room.Started && !hasActiveConnections && (nowUtc - room.LastActivityUtc) >= idleLobbyTtl;

                if ((isSettledExpired || isIdleLobbyExpired) && _rooms.TryRemove(code, out var evicted))
                {
                    evicted.ActiveTurnTimer?.Dispose();
                    evicted.ActiveTurnTimer = null;
                    removed++;
                }
            }
            finally
            {
                room.Gate.Release();
            }
        }
        return removed;
    }
}

public sealed class RoomLifecycleService(
    RoomManager roomManager,
    ILogger<RoomLifecycleService> logger) : IHostedService
{
    public async Task StartAsync(CancellationToken cancellationToken)
    {
        try
        {
            await roomManager.RestoreActiveRoomsAsync(cancellationToken);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Room snapshot restoration on startup failed.");
        }
    }

    public async Task StopAsync(CancellationToken cancellationToken)
    {
        roomManager.StopAcceptingNewRooms();
        if (cancellationToken.IsCancellationRequested)
            return;
        try
        {
            await roomManager.FlushAllActiveRoomsAsync(cancellationToken);
        }
        catch (OperationCanceledException)
        {
            // Shutdown timeout reached
        }
        catch (ObjectDisposedException)
        {
            // Host already disposing
        }
        catch (Exception ex)
        {
            try
            {
                logger.LogError(ex, "Room snapshot flush during shutdown failed.");
            }
            catch (ObjectDisposedException) { }
            catch (AggregateException) { }
        }
    }
}
