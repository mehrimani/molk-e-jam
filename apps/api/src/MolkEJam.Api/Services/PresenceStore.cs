namespace MolkEJam.Api.Services;

public sealed record UserPresenceDto(
    string UserId,
    string Status, // "online" | "in_match" | "offline"
    string? ActiveRoomCode
);

/// <summary>
/// Tracks live player online/in-match presence (in-memory for dev/test, Redis-backed in #17 per ADR 0005).
/// </summary>
public interface IPresenceStore
{
    Task<UserPresenceDto> SetConnectionOnlineAsync(string userId, string connectionId, CancellationToken ct = default);
    Task<UserPresenceDto> RemoveConnectionAsync(string userId, string connectionId, CancellationToken ct = default);
    Task<UserPresenceDto> SetInMatchAsync(string userId, string? roomCode, CancellationToken ct = default);
    Task<UserPresenceDto> GetPresenceAsync(string userId, CancellationToken ct = default);
    Task<IReadOnlyDictionary<string, UserPresenceDto>> GetPresencesAsync(IEnumerable<string> userIds, CancellationToken ct = default);
}

public sealed class InMemoryPresenceStore : IPresenceStore
{
    private readonly object _gate = new();
    private readonly Dictionary<string, HashSet<string>> _connections = new(StringComparer.Ordinal);
    private readonly Dictionary<string, string> _activeRooms = new(StringComparer.Ordinal);

    public Task<UserPresenceDto> SetConnectionOnlineAsync(string userId, string connectionId, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (!_connections.TryGetValue(userId, out var set))
            {
                set = new HashSet<string>(StringComparer.Ordinal);
                _connections[userId] = set;
            }
            set.Add(connectionId);
            return Task.FromResult(BuildSnapshotUnsafe(userId));
        }
    }

    public Task<UserPresenceDto> RemoveConnectionAsync(string userId, string connectionId, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (_connections.TryGetValue(userId, out var set))
            {
                set.Remove(connectionId);
                if (set.Count == 0)
                {
                    _connections.Remove(userId);
                }
            }
            return Task.FromResult(BuildSnapshotUnsafe(userId));
        }
    }

    public Task<UserPresenceDto> SetInMatchAsync(string userId, string? roomCode, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (string.IsNullOrWhiteSpace(roomCode))
            {
                _activeRooms.Remove(userId);
            }
            else
            {
                _activeRooms[userId] = roomCode.Trim().ToUpperInvariant();
            }
            return Task.FromResult(BuildSnapshotUnsafe(userId));
        }
    }

    public Task<UserPresenceDto> GetPresenceAsync(string userId, CancellationToken ct = default)
    {
        lock (_gate)
        {
            return Task.FromResult(BuildSnapshotUnsafe(userId));
        }
    }

    public Task<IReadOnlyDictionary<string, UserPresenceDto>> GetPresencesAsync(IEnumerable<string> userIds, CancellationToken ct = default)
    {
        lock (_gate)
        {
            var result = new Dictionary<string, UserPresenceDto>(StringComparer.Ordinal);
            foreach (var id in userIds.Distinct(StringComparer.Ordinal))
            {
                result[id] = BuildSnapshotUnsafe(id);
            }
            return Task.FromResult<IReadOnlyDictionary<string, UserPresenceDto>>(result);
        }
    }

    private UserPresenceDto BuildSnapshotUnsafe(string userId)
    {
        if (_activeRooms.TryGetValue(userId, out var roomCode) && !string.IsNullOrWhiteSpace(roomCode))
        {
            return new UserPresenceDto(userId, "in_match", roomCode);
        }

        if (_connections.TryGetValue(userId, out var set) && set.Count > 0)
        {
            return new UserPresenceDto(userId, "online", null);
        }

        return new UserPresenceDto(userId, "offline", null);
    }
}
