using System.Collections.Concurrent;
using MolkEJam.Api.Localization;

namespace MolkEJam.Api.Services;

public sealed record RankedQueueEntry(
    string UserId,
    string DisplayName,
    string TokenId,
    int Mmr,
    string ConnectionId,
    DateTime EnqueuedAtUtc
);

public sealed record LeaderboardRecord(
    string UserId,
    string DisplayName,
    int Mmr,
    int Wins,
    int MatchesPlayed
);

public sealed record LeagueTierInfo(
    string TierId,
    string TierNameFa,
    int Division,
    int LpInTier,
    int PointsToNextTier,
    string? NextTierNameFa,
    int ProgressPercent
);

public static class LeagueTierCalculator
{
    private static readonly (string Id, string NameFa, int MinMmr, int MaxMmr, int Division)[] Tiers =
    [
        ("sarbaz_3", ApiText.Get("ranked.tiers.sarbaz_3"), 0, 899, 1),
        ("sarbaz_2", ApiText.Get("ranked.tiers.sarbaz_2"), 900, 999, 1),
        ("marzban_3", ApiText.Get("ranked.tiers.marzban_3"), 1000, 1099, 2),
        ("marzban_2", ApiText.Get("ranked.tiers.marzban_2"), 1100, 1199, 2),
        ("marzban_1", ApiText.Get("ranked.tiers.marzban_1"), 1200, 1299, 3),
        ("pahlavan", ApiText.Get("ranked.tiers.pahlavan"), 1300, 1449, 3),
        ("sepahbod", ApiText.Get("ranked.tiers.sepahbod"), 1450, 1599, 4),
        ("jahan_pahlavan", ApiText.Get("ranked.tiers.jahan_pahlavan"), 1600, int.MaxValue, 4)
    ];

    public static LeagueTierInfo Compute(int mmr)
    {
        var clamped = Math.Max(0, mmr);
        for (var i = 0; i < Tiers.Length; i++)
        {
            var t = Tiers[i];
            if (clamped >= t.MinMmr && clamped <= t.MaxMmr)
            {
                if (i == Tiers.Length - 1)
                {
                    return new LeagueTierInfo(t.Id, t.NameFa, t.Division, clamped - t.MinMmr, 0, null, 100);
                }

                var next = Tiers[i + 1];
                var span = Math.Max(1, next.MinMmr - t.MinMmr);
                var lpInTier = clamped - t.MinMmr;
                var toNext = Math.Max(0, next.MinMmr - clamped);
                var pct = Math.Clamp((int)Math.Round(lpInTier * 100.0 / span), 0, 100);
                return new LeagueTierInfo(t.Id, t.NameFa, t.Division, lpInTier, toNext, next.NameFa, pct);
            }
        }

        return new LeagueTierInfo("marzban_3", ApiText.Get("ranked.tiers.marzban_3"), 2, 0, 100, ApiText.Get("ranked.tiers.marzban_2"), 0);
    }
}

/// <summary>
/// Matchmaking queue abstraction (in-memory for dev/test, Redis-backed in #17 per ADR 0005).
/// </summary>
public interface IMatchmakingQueueStore
{
    Task EnqueueAsync(RankedQueueEntry entry, CancellationToken ct = default);
    Task<bool> RemoveAsync(string userId, CancellationToken ct = default);
    Task<RankedQueueEntry?> RemoveByConnectionIdAsync(string connectionId, CancellationToken ct = default);
    Task<RankedQueueEntry?> GetAsync(string userId, CancellationToken ct = default);
    Task<IReadOnlyList<RankedQueueEntry>> ListAllAsync(CancellationToken ct = default);
    Task<bool> TryDequeueMatchGroupAsync(IReadOnlyList<string> userIds, CancellationToken ct = default);
}

public sealed class InMemoryMatchmakingQueueStore : IMatchmakingQueueStore
{
    private readonly object _gate = new();
    private readonly Dictionary<string, RankedQueueEntry> _entries = new(StringComparer.Ordinal);

    public Task EnqueueAsync(RankedQueueEntry entry, CancellationToken ct = default)
    {
        lock (_gate)
        {
            _entries[entry.UserId] = entry;
        }
        return Task.CompletedTask;
    }

    public Task<bool> RemoveAsync(string userId, CancellationToken ct = default)
    {
        lock (_gate)
        {
            return Task.FromResult(_entries.Remove(userId));
        }
    }

    public Task<RankedQueueEntry?> RemoveByConnectionIdAsync(string connectionId, CancellationToken ct = default)
    {
        lock (_gate)
        {
            var match = _entries.Values.FirstOrDefault(e => string.Equals(e.ConnectionId, connectionId, StringComparison.Ordinal));
            if (match is null) return Task.FromResult<RankedQueueEntry?>(null);
            _entries.Remove(match.UserId);
            return Task.FromResult<RankedQueueEntry?>(match);
        }
    }

    public Task<RankedQueueEntry?> GetAsync(string userId, CancellationToken ct = default)
    {
        lock (_gate)
        {
            return Task.FromResult(_entries.TryGetValue(userId, out var entry) ? entry : null);
        }
    }

    public Task<IReadOnlyList<RankedQueueEntry>> ListAllAsync(CancellationToken ct = default)
    {
        lock (_gate)
        {
            return Task.FromResult<IReadOnlyList<RankedQueueEntry>>(_entries.Values.ToList());
        }
    }

    public Task<bool> TryDequeueMatchGroupAsync(IReadOnlyList<string> userIds, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (userIds.Any(id => !_entries.ContainsKey(id)))
                return Task.FromResult(false);

            foreach (var id in userIds)
                _entries.Remove(id);

            return Task.FromResult(true);
        }
    }
}

/// <summary>
/// Live leaderboard abstraction (in-memory for dev/test, Redis Sorted Set in #17 per ADR 0005).
/// </summary>
public interface ILeaderboardStore
{
    Task UpsertScoreAsync(string seasonId, LeaderboardRecord entry, CancellationToken ct = default);
    Task<IReadOnlyList<LeaderboardRecord>> GetTopAsync(string seasonId, int limit, CancellationToken ct = default);
    Task<int?> GetRankAsync(string seasonId, string userId, CancellationToken ct = default);
    Task<bool> IsEmptyAsync(string seasonId, CancellationToken ct = default);
}

public sealed class InMemoryLeaderboardStore : ILeaderboardStore
{
    private readonly ConcurrentDictionary<string, ConcurrentDictionary<string, LeaderboardRecord>> _seasons = new(StringComparer.Ordinal);

    private ConcurrentDictionary<string, LeaderboardRecord> GetSeason(string seasonId) =>
        _seasons.GetOrAdd(seasonId, _ => new ConcurrentDictionary<string, LeaderboardRecord>(StringComparer.Ordinal));

    public Task UpsertScoreAsync(string seasonId, LeaderboardRecord entry, CancellationToken ct = default)
    {
        GetSeason(seasonId)[entry.UserId] = entry;
        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<LeaderboardRecord>> GetTopAsync(string seasonId, int limit, CancellationToken ct = default)
    {
        var season = GetSeason(seasonId);
        var top = season.Values
            .OrderByDescending(e => e.Mmr)
            .ThenByDescending(e => e.Wins)
            .ThenBy(e => e.UserId, StringComparer.Ordinal)
            .Take(Math.Clamp(limit, 1, 200))
            .ToList();
        return Task.FromResult<IReadOnlyList<LeaderboardRecord>>(top);
    }

    public Task<int?> GetRankAsync(string seasonId, string userId, CancellationToken ct = default)
    {
        var season = GetSeason(seasonId);
        if (!season.ContainsKey(userId)) return Task.FromResult<int?>(null);

        var ordered = season.Values
            .OrderByDescending(e => e.Mmr)
            .ThenByDescending(e => e.Wins)
            .ThenBy(e => e.UserId, StringComparer.Ordinal)
            .ToList();

        var idx = ordered.FindIndex(e => string.Equals(e.UserId, userId, StringComparison.Ordinal));
        return Task.FromResult<int?>(idx >= 0 ? idx + 1 : null);
    }

    public Task<bool> IsEmptyAsync(string seasonId, CancellationToken ct = default) =>
        Task.FromResult(GetSeason(seasonId).IsEmpty);
}
