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

public sealed class ControllableTimeProvider : TimeProvider
{
    private readonly object _lock = new();
    private DateTimeOffset _utcNow;
    private readonly List<FakeTimer> _timers = [];

    public ControllableTimeProvider(DateTimeOffset? startUtc = null)
    {
        _utcNow = startUtc ?? DateTimeOffset.UtcNow;
    }

    public override DateTimeOffset GetUtcNow()
    {
        lock (_lock)
        {
            return _utcNow;
        }
    }

    public void Advance(TimeSpan delta)
    {
        if (delta < TimeSpan.Zero)
            throw new ArgumentOutOfRangeException(nameof(delta), "Cannot advance time backwards.");

        List<(TimerCallback Callback, object? State)> toFire = [];
        lock (_lock)
        {
            _utcNow = _utcNow.Add(delta);
            foreach (var timer in _timers.ToArray())
            {
                if (!timer.Disposed && timer.NextFireUtc <= _utcNow)
                {
                    toFire.Add((timer.Callback, timer.State));
                    if (timer.Period == Timeout.InfiniteTimeSpan || timer.Period <= TimeSpan.Zero)
                    {
                        timer.NextFireUtc = DateTimeOffset.MaxValue;
                    }
                    else
                    {
                        while (timer.NextFireUtc <= _utcNow)
                        {
                            timer.NextFireUtc = timer.NextFireUtc.Add(timer.Period);
                        }
                    }
                }
            }
        }

        foreach (var (callback, state) in toFire)
        {
            callback(state);
        }
    }

    public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period)
    {
        var timer = new FakeTimer(this, callback, state);
        timer.Change(dueTime, period);
        lock (_lock)
        {
            _timers.Add(timer);
        }
        return timer;
    }

    private sealed class FakeTimer(ControllableTimeProvider owner, TimerCallback callback, object? state) : ITimer
    {
        public TimerCallback Callback { get; } = callback;
        public object? State { get; } = state;
        public DateTimeOffset NextFireUtc { get; set; } = DateTimeOffset.MaxValue;
        public TimeSpan Period { get; private set; } = Timeout.InfiniteTimeSpan;
        public bool Disposed { get; private set; }

        public bool Change(TimeSpan dueTime, TimeSpan period)
        {
            lock (owner._lock)
            {
                if (Disposed) return false;
                Period = period;
                if (dueTime == Timeout.InfiniteTimeSpan)
                {
                    NextFireUtc = DateTimeOffset.MaxValue;
                }
                else
                {
                    NextFireUtc = owner._utcNow.Add(dueTime < TimeSpan.Zero ? TimeSpan.Zero : dueTime);
                }
                return true;
            }
        }

        public void Dispose()
        {
            lock (owner._lock)
            {
                Disposed = true;
                NextFireUtc = DateTimeOffset.MaxValue;
                owner._timers.Remove(this);
            }
        }

        public ValueTask DisposeAsync()
        {
            Dispose();
            return ValueTask.CompletedTask;
        }
    }
}

public sealed class ApiTestFactory : WebApplicationFactory<Program>
{
    private readonly SqliteConnection _connection;
    public FakeOtpProvider FakeOtp { get; } = new();
    public ControllableTimeProvider FakeTime { get; } = new();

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
            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(FakeTime);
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
