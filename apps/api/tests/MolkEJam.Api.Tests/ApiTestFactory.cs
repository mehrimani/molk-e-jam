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

public sealed class FakePaymentGateway : IPaymentGateway
{
    private readonly ConcurrentDictionary<string, PaymentGatewayVerifyResult> _configuredReceipts = new(StringComparer.Ordinal);
    private readonly ConcurrentQueue<PaymentGatewayInitiateRequest> _initiateCalls = new();
    private readonly ConcurrentQueue<PaymentGatewayVerifyRequest> _verifyCalls = new();

    public bool AutoApproveUnknownReceipts { get; set; } = true;

    public IReadOnlyCollection<PaymentGatewayInitiateRequest> InitiateCalls => _initiateCalls;
    public IReadOnlyCollection<PaymentGatewayVerifyRequest> VerifyCalls => _verifyCalls;

    public void ConfigureReceipt(
        string externalReceiptId,
        bool verified,
        string? skuId = null,
        string? provider = null,
        string? currency = null,
        decimal amount = 0,
        string? errorCode = null,
        string? errorMessage = null)
    {
        _configuredReceipts[externalReceiptId] = new PaymentGatewayVerifyResult(
            Verified: verified,
            ExternalReceiptId: externalReceiptId,
            VerifiedSkuId: skuId,
            Provider: provider,
            Currency: currency,
            Amount: amount,
            ErrorCode: errorCode,
            ErrorMessage: errorMessage);
    }

    public Task<PaymentGatewayInitiateResult> InitiateAsync(PaymentGatewayInitiateRequest request, CancellationToken ct = default)
    {
        _initiateCalls.Enqueue(request);
        var token = $"fake-checkout-{request.Provider}-{Guid.NewGuid():N}";
        return Task.FromResult(new PaymentGatewayInitiateResult(
            Success: true,
            CheckoutToken: token,
            CheckoutUrl: $"https://fake-gateway.test/{request.Provider}/{token}"));
    }

    public Task<PaymentGatewayVerifyResult> VerifyReceiptAsync(PaymentGatewayVerifyRequest request, CancellationToken ct = default)
    {
        _verifyCalls.Enqueue(request);
        if (_configuredReceipts.TryGetValue(request.ExternalReceiptId, out var configured))
        {
            return Task.FromResult(configured with
            {
                VerifiedSkuId = configured.VerifiedSkuId ?? request.SkuId,
                Provider = configured.Provider ?? request.Provider,
                Currency = configured.Currency ?? request.Currency,
                Amount = configured.Amount > 0 ? configured.Amount : request.ExpectedAmount
            });
        }

        if (!AutoApproveUnknownReceipts || request.ReceiptToken.StartsWith("invalid", StringComparison.OrdinalIgnoreCase))
        {
            return Task.FromResult(new PaymentGatewayVerifyResult(
                Verified: false,
                ExternalReceiptId: request.ExternalReceiptId,
                VerifiedSkuId: null,
                Provider: request.Provider,
                Currency: request.Currency,
                Amount: 0,
                ErrorCode: "payment_verification_failed",
                ErrorMessage: "رسید پرداخت نامعتبر است."));
        }

        return Task.FromResult(new PaymentGatewayVerifyResult(
            Verified: true,
            ExternalReceiptId: request.ExternalReceiptId,
            VerifiedSkuId: request.SkuId,
            Provider: request.Provider,
            Currency: request.Currency,
            Amount: request.ExpectedAmount));
    }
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
    public FakePaymentGateway FakePayment { get; } = new();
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
            services.RemoveAll<IPaymentGateway>();
            services.AddSingleton<IPaymentGateway>(FakePayment);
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
