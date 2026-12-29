using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace MolkEJam.Api.Data;

/// <summary>
/// Design-time factory ensuring EF Core migrations always generate PostgreSQL (Npgsql) schemas,
/// regardless of the default SQLite connection in appsettings.json.
/// </summary>
public sealed class PostgresAppDbContextFactory : IDesignTimeDbContextFactory<AppDbContext>
{
    public AppDbContext CreateDbContext(string[] args)
    {
        var connStr = Environment.GetEnvironmentVariable("DATABASE_CONNECTION_STRING")
            ?? "Host=localhost;Port=5432;Database=molkejam;Username=postgres;Password=postgres";

        var optionsBuilder = new DbContextOptionsBuilder<AppDbContext>();
        optionsBuilder.UseNpgsql(connStr);
        return new AppDbContext(optionsBuilder.Options);
    }
}
