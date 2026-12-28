using System.Text.Json;
using StackExchange.Redis;

namespace MolkEJam.Api.Services;

/// <summary>
/// Redis Sorted Set leaderboard adapter per ADR 0005.
/// </summary>
public sealed class RedisLeaderboardStore(IConnectionMultiplexer redis) : ILeaderboardStore
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    private static string ScoresKey(string seasonId) => $"molk:lb:{seasonId}:scores";
    private static string MetaKey(string seasonId) => $"molk:lb:{seasonId}:meta";

    private static double ComputeCompositeScore(int mmr, int wins) =>
        (mmr * 1_000_000.0) + Math.Clamp(wins, 0, 999_999);

    public async Task UpsertScoreAsync(string seasonId, LeaderboardRecord entry, CancellationToken ct = default)
    {
        var db = redis.GetDatabase();
        var score = ComputeCompositeScore(entry.Mmr, entry.Wins);
        var json = JsonSerializer.Serialize(entry, JsonOpts);

        var batch = db.CreateBatch();
        var t1 = batch.SortedSetAddAsync(ScoresKey(seasonId), entry.UserId, score);
        var t2 = batch.HashSetAsync(MetaKey(seasonId), entry.UserId, json);
        batch.Execute();
        await Task.WhenAll(t1, t2);
    }

    public async Task<IReadOnlyList<LeaderboardRecord>> GetTopAsync(string seasonId, int limit, CancellationToken ct = default)
    {
        var db = redis.GetDatabase();
        var take = Math.Clamp(limit, 1, 200);
        var topMembers = await db.SortedSetRangeByRankWithScoresAsync(
            ScoresKey(seasonId),
            start: 0,
            stop: take - 1,
            order: Order.Descending);

        if (topMembers.Length == 0)
            return [];

        var userIds = topMembers.Select(m => m.Element).ToArray();
        var metaValues = await db.HashGetAsync(MetaKey(seasonId), userIds);

        var results = new List<LeaderboardRecord>(topMembers.Length);
        for (var i = 0; i < topMembers.Length; i++)
        {
            var userId = topMembers[i].Element.ToString();
            var raw = metaValues[i];
            if (raw.HasValue)
            {
                var parsed = JsonSerializer.Deserialize<LeaderboardRecord>(raw.ToString(), JsonOpts);
                if (parsed is not null)
                {
                    results.Add(parsed);
                    continue;
                }
            }

            var mmr = (int)Math.Floor(topMembers[i].Score / 1_000_000.0);
            var wins = (int)Math.Round(topMembers[i].Score - (mmr * 1_000_000.0));
            results.Add(new LeaderboardRecord(userId, userId, mmr, Math.Max(0, wins), Math.Max(0, wins)));
        }

        return results;
    }

    public async Task<int?> GetRankAsync(string seasonId, string userId, CancellationToken ct = default)
    {
        var db = redis.GetDatabase();
        var rank = await db.SortedSetRankAsync(ScoresKey(seasonId), userId, Order.Descending);
        return rank.HasValue ? (int)rank.Value + 1 : null;
    }

    public async Task<bool> IsEmptyAsync(string seasonId, CancellationToken ct = default)
    {
        var db = redis.GetDatabase();
        var len = await db.SortedSetLengthAsync(ScoresKey(seasonId));
        return len == 0;
    }
}

/// <summary>
/// Redis-backed ranked matchmaking queue adapter per ADR 0005.
/// </summary>
public sealed class RedisMatchmakingQueueStore(IConnectionMultiplexer redis) : IMatchmakingQueueStore
{
    private const string EntriesKey = "molk:mm:entries";
    private const string OrderKey = "molk:mm:order";
    private const string ConnKey = "molk:mm:conn";

    private const string DequeueGroupLua = @"
for i = 1, #ARGV do
  if redis.call('HEXISTS', KEYS[1], ARGV[i]) == 0 then
    return 0
  end
end
for i = 1, #ARGV do
  local raw = redis.call('HGET', KEYS[1], ARGV[i])
  if raw then
    local ok, obj = pcall(cjson.decode, raw)
    if ok and obj and obj.connectionId then
      redis.call('HDEL', KEYS[3], obj.connectionId)
    end
  end
  redis.call('HDEL', KEYS[1], ARGV[i])
  redis.call('ZREM', KEYS[2], ARGV[i])
end
return 1
";

    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public async Task EnqueueAsync(RankedQueueEntry entry, CancellationToken ct = default)
    {
        var db = redis.GetDatabase();
        var json = JsonSerializer.Serialize(entry, JsonOpts);
        var score = new DateTimeOffset(DateTime.SpecifyKind(entry.EnqueuedAtUtc, DateTimeKind.Utc)).ToUnixTimeMilliseconds();

        var batch = db.CreateBatch();
        var t1 = batch.HashSetAsync(EntriesKey, entry.UserId, json);
        var t2 = batch.SortedSetAddAsync(OrderKey, entry.UserId, score);
        var t3 = batch.HashSetAsync(ConnKey, entry.ConnectionId, entry.UserId);
        batch.Execute();
        await Task.WhenAll(t1, t2, t3);
    }

    public async Task<bool> RemoveAsync(string userId, CancellationToken ct = default)
    {
        var db = redis.GetDatabase();
        var existingRaw = await db.HashGetAsync(EntriesKey, userId);
        if (!existingRaw.HasValue)
            return false;

        var existing = JsonSerializer.Deserialize<RankedQueueEntry>(existingRaw.ToString(), JsonOpts);
        var batch = db.CreateBatch();
        var t1 = batch.HashDeleteAsync(EntriesKey, userId);
        var t2 = batch.SortedSetRemoveAsync(OrderKey, userId);
        Task t3 = existing is not null
            ? batch.HashDeleteAsync(ConnKey, existing.ConnectionId)
            : Task.CompletedTask;
        batch.Execute();
        await Task.WhenAll(t1, t2, t3);
        return await t1;
    }

    public async Task<RankedQueueEntry?> RemoveByConnectionIdAsync(string connectionId, CancellationToken ct = default)
    {
        var db = redis.GetDatabase();
        var userIdVal = await db.HashGetAsync(ConnKey, connectionId);
        if (!userIdVal.HasValue)
            return null;

        var userId = userIdVal.ToString();
        var existingRaw = await db.HashGetAsync(EntriesKey, userId);
        var existing = existingRaw.HasValue
            ? JsonSerializer.Deserialize<RankedQueueEntry>(existingRaw.ToString(), JsonOpts)
            : null;

        if (existing is null || !string.Equals(existing.ConnectionId, connectionId, StringComparison.Ordinal))
        {
            // Stale connectionId mapping: remove only the stale ConnKey entry and preserve the active queue entry
            await db.HashDeleteAsync(ConnKey, connectionId);
            return null;
        }

        var batch = db.CreateBatch();
        var t1 = batch.HashDeleteAsync(EntriesKey, userId);
        var t2 = batch.SortedSetRemoveAsync(OrderKey, userId);
        var t3 = batch.HashDeleteAsync(ConnKey, connectionId);
        batch.Execute();
        await Task.WhenAll(t1, t2, t3);
        return existing;
    }

    public async Task<RankedQueueEntry?> GetAsync(string userId, CancellationToken ct = default)
    {
        var db = redis.GetDatabase();
        var raw = await db.HashGetAsync(EntriesKey, userId);
        return raw.HasValue
            ? JsonSerializer.Deserialize<RankedQueueEntry>(raw.ToString(), JsonOpts)
            : null;
    }

    public async Task<IReadOnlyList<RankedQueueEntry>> ListAllAsync(CancellationToken ct = default)
    {
        var db = redis.GetDatabase();
        var all = await db.HashGetAllAsync(EntriesKey);
        var list = new List<RankedQueueEntry>(all.Length);
        foreach (var kv in all)
        {
            if (kv.Value.HasValue)
            {
                var parsed = JsonSerializer.Deserialize<RankedQueueEntry>(kv.Value.ToString(), JsonOpts);
                if (parsed is not null) list.Add(parsed);
            }
        }
        return list;
    }

    public async Task<bool> TryDequeueMatchGroupAsync(IReadOnlyList<string> userIds, CancellationToken ct = default)
    {
        if (userIds.Count == 0) return false;
        var db = redis.GetDatabase();
        var keys = new RedisKey[] { EntriesKey, OrderKey, ConnKey };
        var args = userIds.Select(id => (RedisValue)id).ToArray();
        var result = (int)await db.ScriptEvaluateAsync(DequeueGroupLua, keys, args);
        return result == 1;
    }
}

/// <summary>
/// Redis-backed online/in-match presence store per ADR 0005.
/// </summary>
public sealed class RedisPresenceStore(IConnectionMultiplexer redis) : IPresenceStore
{
    private const string ActiveRoomsKey = "molk:presence:rooms";
    private static readonly TimeSpan ConnectionKeyTtl = TimeSpan.FromHours(6);

    private static string ConnsKey(string userId) => $"molk:presence:conns:{userId}";

    public async Task<UserPresenceDto> SetConnectionOnlineAsync(string userId, string connectionId, CancellationToken ct = default)
    {
        var db = redis.GetDatabase();
        var key = ConnsKey(userId);
        await db.SetAddAsync(key, connectionId);
        await db.KeyExpireAsync(key, ConnectionKeyTtl);
        return await GetPresenceAsync(userId, ct);
    }

    public async Task<UserPresenceDto> RemoveConnectionAsync(string userId, string connectionId, CancellationToken ct = default)
    {
        var db = redis.GetDatabase();
        await db.SetRemoveAsync(ConnsKey(userId), connectionId);
        return await GetPresenceAsync(userId, ct);
    }

    public async Task<UserPresenceDto> SetInMatchAsync(string userId, string? roomCode, CancellationToken ct = default)
    {
        var db = redis.GetDatabase();
        if (string.IsNullOrWhiteSpace(roomCode))
        {
            await db.HashDeleteAsync(ActiveRoomsKey, userId);
        }
        else
        {
            await db.HashSetAsync(ActiveRoomsKey, userId, roomCode.Trim().ToUpperInvariant());
        }

        return await GetPresenceAsync(userId, ct);
    }

    public async Task<UserPresenceDto> GetPresenceAsync(string userId, CancellationToken ct = default)
    {
        var db = redis.GetDatabase();
        var roomVal = await db.HashGetAsync(ActiveRoomsKey, userId);
        if (roomVal.HasValue && !string.IsNullOrWhiteSpace(roomVal.ToString()))
        {
            return new UserPresenceDto(userId, "in_match", roomVal.ToString());
        }

        var connCount = await db.SetLengthAsync(ConnsKey(userId));
        return connCount > 0
            ? new UserPresenceDto(userId, "online", null)
            : new UserPresenceDto(userId, "offline", null);
    }

    public async Task<IReadOnlyDictionary<string, UserPresenceDto>> GetPresencesAsync(IEnumerable<string> userIds, CancellationToken ct = default)
    {
        var distinct = userIds.Distinct(StringComparer.Ordinal).ToArray();
        var result = new Dictionary<string, UserPresenceDto>(distinct.Length, StringComparer.Ordinal);
        if (distinct.Length == 0)
            return result;

        var db = redis.GetDatabase();
        var roomFields = distinct.Select(id => (RedisValue)id).ToArray();
        var roomValues = await db.HashGetAsync(ActiveRoomsKey, roomFields);

        var connTasks = new Task<long>[distinct.Length];
        var batch = db.CreateBatch();
        for (var i = 0; i < distinct.Length; i++)
        {
            connTasks[i] = batch.SetLengthAsync(ConnsKey(distinct[i]));
        }
        batch.Execute();
        await Task.WhenAll(connTasks);

        for (var i = 0; i < distinct.Length; i++)
        {
            var id = distinct[i];
            if (roomValues[i].HasValue && !string.IsNullOrWhiteSpace(roomValues[i].ToString()))
            {
                result[id] = new UserPresenceDto(id, "in_match", roomValues[i].ToString());
            }
            else if (connTasks[i].Result > 0)
            {
                result[id] = new UserPresenceDto(id, "online", null);
            }
            else
            {
                result[id] = new UserPresenceDto(id, "offline", null);
            }
        }

        return result;
    }
}

/// <summary>
/// Redis Sorted Set sliding-window rate limiter per ADR 0005.
/// </summary>
public sealed class RedisRateLimitStore(IConnectionMultiplexer redis, TimeProvider timeProvider) : IRateLimitStore
{
    private const string SlidingWindowLua = @"
local key = KEYS[1]
local nowMs = tonumber(ARGV[1])
local windowMs = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]

redis.call('ZREMRANGEBYSCORE', key, '-inf', nowMs - windowMs)
local count = redis.call('ZCARD', key)
if count >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local retryMs = windowMs
  if oldest and #oldest >= 2 then
    retryMs = math.max(0, (tonumber(oldest[2]) + windowMs) - nowMs)
  end
  return {0, 0, retryMs}
end

redis.call('ZADD', key, nowMs, member)
redis.call('PEXPIRE', key, windowMs + 1000)
return {1, math.max(0, limit - (count + 1)), 0}
";

    public async Task<RateLimitDecision> TryAcquireAsync(
        string key,
        int limit,
        TimeSpan window,
        CancellationToken ct = default)
    {
        if (limit <= 0)
            return new RateLimitDecision(false, 0, window);

        if (window <= TimeSpan.Zero)
            return new RateLimitDecision(true, limit - 1, TimeSpan.Zero);

        var db = redis.GetDatabase();
        var nowMs = timeProvider.GetUtcNow().ToUnixTimeMilliseconds();
        var windowMs = Math.Max(1L, (long)Math.Ceiling(window.TotalMilliseconds));
        var member = $"{nowMs}:{Guid.NewGuid():N}";

        var raw = (RedisResult[]?)await db.ScriptEvaluateAsync(
            SlidingWindowLua,
            new RedisKey[] { $"molk:rl:{key}" },
            new RedisValue[] { nowMs, windowMs, limit, member });

        if (raw is null || raw.Length < 3)
            return new RateLimitDecision(true, Math.Max(0, limit - 1), TimeSpan.Zero);

        var allowed = (int)raw[0] == 1;
        var remaining = (int)raw[1];
        var retryMs = (long)raw[2];
        return new RateLimitDecision(allowed, remaining, TimeSpan.FromMilliseconds(retryMs));
    }
}
