using Microsoft.Extensions.Diagnostics.HealthChecks;
using MolkEJam.Api.Data;
using StackExchange.Redis;

namespace MolkEJam.Api.Services;

public sealed class DatabaseHealthCheck(
    IServiceScopeFactory scopeFactory,
    ILogger<DatabaseHealthCheck> logger) : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        try
        {
            using var scope = scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var canConnect = await db.Database.CanConnectAsync(cancellationToken);
            return canConnect
                ? HealthCheckResult.Healthy("database_ok")
                : HealthCheckResult.Unhealthy("database_unreachable");
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Database readiness health check failed.");
            return HealthCheckResult.Unhealthy("database_error");
        }
    }
}

public sealed class RedisHealthCheck(
    IConnectionMultiplexer redis,
    ILogger<RedisHealthCheck> logger) : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        try
        {
            var db = redis.GetDatabase();
            var latency = await db.PingAsync();
            return HealthCheckResult.Healthy($"redis_ok:{Math.Round(latency.TotalMilliseconds, 1)}ms");
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Redis readiness health check failed.");
            return HealthCheckResult.Unhealthy("redis_unreachable");
        }
    }
}
