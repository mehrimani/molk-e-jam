using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using Npgsql;
using StackExchange.Redis;

namespace MolkEJam.Api.Services;

public static class InfrastructureExtensions
{
    public static bool ShouldUsePostgres(IConfiguration configuration)
    {
        var explicitProvider = configuration["Database:Provider"]?.Trim();
        if (!string.IsNullOrWhiteSpace(explicitProvider))
        {
            if (explicitProvider.Equals("Postgres", StringComparison.OrdinalIgnoreCase) ||
                explicitProvider.Equals("PostgreSQL", StringComparison.OrdinalIgnoreCase) ||
                explicitProvider.Equals("Npgsql", StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }

            if (explicitProvider.Equals("Sqlite", StringComparison.OrdinalIgnoreCase))
            {
                return false;
            }
        }

        var connStr = configuration.GetConnectionString("Default")?.Trim();
        if (string.IsNullOrWhiteSpace(connStr))
            return false;

        return connStr.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) ||
               connStr.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase) ||
               connStr.Contains("Host=", StringComparison.OrdinalIgnoreCase);
    }

    public static string NormalizePostgresConnectionString(string connectionString)
    {
        var trimmed = connectionString.Trim();
        if (!trimmed.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) &&
            !trimmed.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
        {
            return trimmed;
        }

        var uri = new Uri(trimmed);
        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = uri.AbsolutePath.TrimStart('/')
        };

        if (!string.IsNullOrEmpty(uri.UserInfo))
        {
            var parts = uri.UserInfo.Split(':', 2);
            builder.Username = Uri.UnescapeDataString(parts[0]);
            if (parts.Length > 1)
            {
                builder.Password = Uri.UnescapeDataString(parts[1]);
            }
        }

        if (!string.IsNullOrEmpty(uri.Query))
        {
            var pairs = uri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries);
            foreach (var pair in pairs)
            {
                var kv = pair.Split('=', 2);
                var key = Uri.UnescapeDataString(kv[0]).Trim();
                var value = kv.Length > 1 ? Uri.UnescapeDataString(kv[1]).Trim() : string.Empty;
                if (string.IsNullOrWhiteSpace(key)) continue;
                builder[NormalizePostgresQueryKey(key)] = value;
            }
        }

        return builder.ConnectionString;
    }

    private static string NormalizePostgresQueryKey(string key) =>
        key.ToLowerInvariant() switch
        {
            "sslmode" => "SslMode",
            "maxpoolsize" => "Maximum Pool Size",
            "minpoolsize" => "Minimum Pool Size",
            "commandtimeout" => "Command Timeout",
            "timeout" => "Timeout",
            _ => key
        };

    public static IServiceCollection AddMolkEJamPersistence(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var defaultConn = configuration.GetConnectionString("Default");
        if (ShouldUsePostgres(configuration))
        {
            if (string.IsNullOrWhiteSpace(defaultConn))
            {
                throw new InvalidOperationException("Database:Provider is set to Postgres, but ConnectionStrings:Default is missing.");
            }

            var npgsqlConn = NormalizePostgresConnectionString(defaultConn);
            services.AddDbContext<AppDbContext>(opt =>
                opt.UseNpgsql(npgsqlConn, npgsql =>
                {
                    npgsql.EnableRetryOnFailure(
                        maxRetryCount: 3,
                        maxRetryDelay: TimeSpan.FromSeconds(5),
                        errorCodesToAdd: null);
                }));
        }
        else
        {
            services.AddDbContext<AppDbContext>(opt =>
                opt.UseSqlite(string.IsNullOrWhiteSpace(defaultConn) ? "Data Source=molk-e-jam.db" : defaultConn));
        }

        return services;
    }

    public static IServiceCollection AddMolkEJamRealtimeStores(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.AddMemoryCache();
        services.AddSingleton<MolkEJamMetrics>();
        services.AddSingleton<InMemoryRateLimitStore>();
        services.AddSingleton<IGameCacheService, GameCacheService>();

        var redisConn = configuration.GetConnectionString("Redis")?.Trim();
        if (!string.IsNullOrWhiteSpace(redisConn))
        {
            services.AddSingleton<IConnectionMultiplexer>(_ =>
            {
                var options = ConfigurationOptions.Parse(redisConn);
                if (!redisConn.Contains("abortConnect", StringComparison.OrdinalIgnoreCase))
                {
                    options.AbortOnConnectFail = false;
                }
                return ConnectionMultiplexer.Connect(options);
            });
            services.AddSingleton<ILeaderboardStore, RedisLeaderboardStore>();
            services.AddSingleton<IMatchmakingQueueStore, RedisMatchmakingQueueStore>();
            services.AddSingleton<IPresenceStore, RedisPresenceStore>();
            services.AddSingleton<IRateLimitStore, RedisRateLimitStore>();
        }
        else
        {
            services.AddSingleton<ILeaderboardStore, InMemoryLeaderboardStore>();
            services.AddSingleton<IMatchmakingQueueStore, InMemoryMatchmakingQueueStore>();
            services.AddSingleton<IPresenceStore, InMemoryPresenceStore>();
            services.AddSingleton<IRateLimitStore>(sp => sp.GetRequiredService<InMemoryRateLimitStore>());
        }

        return services;
    }
}
