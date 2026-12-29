using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;
using StackExchange.Redis;

namespace MolkEJam.Api.Services;

/// <summary>
/// Two-level (L1 Memory + optional L2 Redis) cache with versioned key prefix.
/// Never use this for wallets or payment verification state.
/// </summary>
public interface IGameCacheService
{
    Task<T> GetOrCreateAsync<T>(
        string key,
        Func<CancellationToken, Task<T>> factory,
        TimeSpan l1Ttl,
        TimeSpan? l2Ttl = null,
        CancellationToken ct = default);

    Task RemoveAsync(string key, CancellationToken ct = default);
}

public sealed class GameCacheService(
    IMemoryCache memoryCache,
    ILogger<GameCacheService> logger,
    MolkEJamMetrics metrics,
    IConnectionMultiplexer? redis = null) : IGameCacheService
{
    public const string KeyPrefix = "molk:v1:";
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    private static string FullKey(string key) => $"{KeyPrefix}{key}";

    public async Task<T> GetOrCreateAsync<T>(
        string key,
        Func<CancellationToken, Task<T>> factory,
        TimeSpan l1Ttl,
        TimeSpan? l2Ttl = null,
        CancellationToken ct = default)
    {
        var fullKey = FullKey(key);
        if (memoryCache.TryGetValue(fullKey, out T? cachedL1) && cachedL1 is not null)
        {
            return cachedL1;
        }

        if (l2Ttl.HasValue && redis is not null)
        {
            try
            {
                var db = redis.GetDatabase();
                var raw = await db.StringGetAsync(fullKey);
                if (raw.HasValue)
                {
                    var parsed = JsonSerializer.Deserialize<T>(raw.ToString(), JsonOpts);
                    if (parsed is not null)
                    {
                        memoryCache.Set(fullKey, parsed, l1Ttl);
                        return parsed;
                    }
                }
            }
            catch (Exception ex) when (ex is RedisException or RedisTimeoutException)
            {
                metrics.RecordRedisFallback("cache", "get");
                logger.LogWarning(ex, "Redis L2 cache read failed for key {CacheKey}; falling back.", key);
            }
        }

        var value = await factory(ct);
        if (value is not null)
        {
            memoryCache.Set(fullKey, value, l1Ttl);
            if (l2Ttl.HasValue && redis is not null)
            {
                try
                {
                    var db = redis.GetDatabase();
                    var payload = JsonSerializer.Serialize(value, JsonOpts);
                    await db.StringSetAsync(fullKey, payload, l2Ttl.Value);
                }
                catch (Exception ex) when (ex is RedisException or RedisTimeoutException)
                {
                    metrics.RecordRedisFallback("cache", "set");
                    logger.LogWarning(ex, "Redis L2 cache write failed for key {CacheKey}.", key);
                }
            }
        }

        return value;
    }

    public async Task RemoveAsync(string key, CancellationToken ct = default)
    {
        var fullKey = FullKey(key);
        memoryCache.Remove(fullKey);

        if (redis is not null)
        {
            try
            {
                var db = redis.GetDatabase();
                await db.KeyDeleteAsync(fullKey);
            }
            catch (Exception ex) when (ex is RedisException or RedisTimeoutException)
            {
                metrics.RecordRedisFallback("cache", "delete");
                logger.LogWarning(ex, "Redis L2 cache delete failed for key {CacheKey}.", key);
            }
        }
    }
}
