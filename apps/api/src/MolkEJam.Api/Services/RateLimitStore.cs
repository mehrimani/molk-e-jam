using System.Collections.Concurrent;

namespace MolkEJam.Api.Services;

public sealed record RateLimitDecision(
    bool Allowed,
    int Remaining,
    TimeSpan RetryAfter
);

/// <summary>
/// Sliding-window rate limiter abstraction (in-memory for dev/test, Redis Sorted Set in production per ADR 0005).
/// </summary>
public interface IRateLimitStore
{
    Task<RateLimitDecision> TryAcquireAsync(
        string key,
        int limit,
        TimeSpan window,
        CancellationToken ct = default);
}

public sealed class InMemoryRateLimitStore(TimeProvider timeProvider) : IRateLimitStore
{
    private sealed class Bucket
    {
        public object Gate { get; } = new();
        public Queue<DateTimeOffset> Timestamps { get; } = new();
    }

    private readonly ConcurrentDictionary<string, Bucket> _buckets = new(StringComparer.Ordinal);

    public Task<RateLimitDecision> TryAcquireAsync(
        string key,
        int limit,
        TimeSpan window,
        CancellationToken ct = default)
    {
        if (limit <= 0)
        {
            return Task.FromResult(new RateLimitDecision(false, 0, window));
        }

        if (window <= TimeSpan.Zero)
        {
            return Task.FromResult(new RateLimitDecision(true, limit - 1, TimeSpan.Zero));
        }

        var now = timeProvider.GetUtcNow();
        var cutoff = now - window;
        var bucket = _buckets.GetOrAdd(key, _ => new Bucket());

        lock (bucket.Gate)
        {
            while (bucket.Timestamps.Count > 0 && bucket.Timestamps.Peek() <= cutoff)
            {
                bucket.Timestamps.Dequeue();
            }

            if (bucket.Timestamps.Count >= limit)
            {
                var oldest = bucket.Timestamps.Peek();
                var retryAfter = (oldest + window) - now;
                if (retryAfter < TimeSpan.Zero) retryAfter = TimeSpan.Zero;
                return Task.FromResult(new RateLimitDecision(false, 0, retryAfter));
            }

            bucket.Timestamps.Enqueue(now);
            var remaining = Math.Max(0, limit - bucket.Timestamps.Count);
            return Task.FromResult(new RateLimitDecision(true, remaining, TimeSpan.Zero));
        }
    }
}
