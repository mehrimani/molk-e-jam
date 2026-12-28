using System.Collections.Concurrent;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using MolkEJam.Api.Data;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Tests;

public sealed class FakeOtpProvider : IOtpProvider
{
    private readonly ConcurrentDictionary<string, string> _codes = new();

    public Task SendOtpAsync(string phoneNumber, string code, CancellationToken ct = default)
    {
        _codes[phoneNumber] = code;
        return Task.CompletedTask;
    }

    public string? GetLastCode(string phoneNumber) =>
        _codes.TryGetValue(phoneNumber, out var code) ? code : null;
}

public sealed class ApiTestFactory : WebApplicationFactory<Program>
{
    private readonly SqliteConnection _connection;
    public FakeOtpProvider FakeOtp { get; } = new();

    public ApiTestFactory()
    {
        _connection = new SqliteConnection("DataSource=:memory:");
        _connection.Open();
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<DbContextOptions<AppDbContext>>();
            services.AddDbContext<AppDbContext>(opt => opt.UseSqlite(_connection));
            services.RemoveAll<IOtpProvider>();
            services.AddSingleton<IOtpProvider>(FakeOtp);
        });
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing)
        {
            _connection.Dispose();
        }
    }
}
