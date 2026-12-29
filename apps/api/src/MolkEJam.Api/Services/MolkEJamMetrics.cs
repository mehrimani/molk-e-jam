using System.Diagnostics.Metrics;

namespace MolkEJam.Api.Services;

public sealed class MolkEJamMetrics
{
    public const string MeterName = "MolkEJam.Api";

    private readonly Meter _meter = new(MeterName);
    private readonly Counter<long> _redisFallbacks;
    private readonly Counter<long> _roomPersistFailures;
    private readonly Counter<long> _settlementHookFailures;
    private readonly Counter<long> _settlementOutboxRetries;
    private readonly Counter<long> _otpFailures;
    private readonly Counter<long> _iapFailures;
    private readonly Counter<long> _concurrencyConflicts;

    public MolkEJamMetrics()
    {
        _redisFallbacks = _meter.CreateCounter<long>("molk.redis.fallbacks");
        _roomPersistFailures = _meter.CreateCounter<long>("molk.rooms.persist_failures");
        _settlementHookFailures = _meter.CreateCounter<long>("molk.settlement.hook_failures");
        _settlementOutboxRetries = _meter.CreateCounter<long>("molk.settlement.outbox_retries");
        _otpFailures = _meter.CreateCounter<long>("molk.otp.failures");
        _iapFailures = _meter.CreateCounter<long>("molk.iap.failures");
        _concurrencyConflicts = _meter.CreateCounter<long>("molk.db.concurrency_conflicts");
    }

    public void RecordRedisFallback(string store, string operation) =>
        _redisFallbacks.Add(1, new KeyValuePair<string, object?>("store", store), new KeyValuePair<string, object?>("op", operation));

    public void RecordRoomPersistFailure() => _roomPersistFailures.Add(1);

    public void RecordSettlementHookFailure(string hookName) =>
        _settlementHookFailures.Add(1, new KeyValuePair<string, object?>("hook", hookName));

    public void RecordSettlementOutboxRetry(string hookName) =>
        _settlementOutboxRetries.Add(1, new KeyValuePair<string, object?>("hook", hookName));

    public void RecordOtpFailure() => _otpFailures.Add(1);

    public void RecordIapFailure(string provider) =>
        _iapFailures.Add(1, new KeyValuePair<string, object?>("provider", provider));

    public void RecordConcurrencyConflict() => _concurrencyConflicts.Add(1);
}
