using System.Collections.Concurrent;
using MolkEJam.Api.Localization;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;

namespace MolkEJam.Api.Services;

public static class WalletCurrencies
{
    public const string TreasuryGold = "treasury_gold";
    public const string FarrahGems = "farrah_gems";

    public static string? Normalize(string? currency)
    {
        if (string.IsNullOrWhiteSpace(currency)) return null;
        return currency.Trim().ToLowerInvariant() switch
        {
            TreasuryGold => TreasuryGold,
            FarrahGems => FarrahGems,
            _ => null
        };
    }
}

public enum WalletMutationError
{
    None,
    InvalidInput,
    UserNotFound,
    InsufficientBalance,
    IdempotencyConflict,
    ConcurrencyConflict
}

public sealed record WalletSnapshotDto(
    string UserId,
    int TreasuryGold,
    int FarrahGems,
    long RowVersion,
    DateTime UpdatedAtUtc
);

public sealed record WalletTransactionDto(
    long Id,
    string UserId,
    string Currency,
    string Direction,
    int Amount,
    int SignedDelta,
    int BalanceAfter,
    string IdempotencyKey,
    string Reason,
    string? ReferenceId,
    DateTime CreatedAtUtc
);

public sealed record WalletLedgerResponse(
    WalletSnapshotDto Wallet,
    IReadOnlyList<WalletTransactionDto> Transactions
);

public sealed record WalletMutationRequest(
    string Currency,
    int Amount,
    string IdempotencyKey,
    string Reason,
    string? ReferenceId = null
);

public sealed record WalletMutationResult(
    WalletMutationError Error,
    string? ErrorMessage,
    bool WasDuplicate,
    WalletSnapshotDto? Wallet,
    WalletTransactionDto? Transaction
);

public interface IWalletLedgerService
{
    Task<WalletSnapshotDto?> GetWalletAsync(string userId, CancellationToken ct = default);
    Task<WalletLedgerResponse?> GetLedgerAsync(string userId, int limit = 50, string? currency = null, CancellationToken ct = default);
    Task<WalletMutationResult> CreditAsync(
        string userId,
        string currency,
        int amount,
        string idempotencyKey,
        string reason,
        string? referenceId = null,
        CancellationToken ct = default);
    Task<WalletMutationResult> DebitAsync(
        string userId,
        string currency,
        int amount,
        string idempotencyKey,
        string reason,
        string? referenceId = null,
        CancellationToken ct = default);
}

public sealed class WalletConcurrencyGate
{
    private sealed class GateEntry
    {
        public SemaphoreSlim Semaphore { get; } = new(1, 1);
        public long LastUsedTicks;
    }

    private readonly ConcurrentDictionary<string, GateEntry> _locks = new(StringComparer.Ordinal);
    private int _operationCount;
    private static readonly TimeSpan IdleTtl = TimeSpan.FromMinutes(30);
    private const int PruneInterval = 256;

    public SemaphoreSlim GetUserGate(string userId)
    {
        var nowTicks = DateTime.UtcNow.Ticks;
        var entry = _locks.GetOrAdd(userId, static _ => new GateEntry());
        Volatile.Write(ref entry.LastUsedTicks, nowTicks);

        if ((Interlocked.Increment(ref _operationCount) % PruneInterval) == 0)
        {
            PruneIdle(nowTicks);
        }

        return entry.Semaphore;
    }

    private void PruneIdle(long nowTicks)
    {
        var cutoffTicks = nowTicks - IdleTtl.Ticks;
        foreach (var (key, entry) in _locks)
        {
            if (Volatile.Read(ref entry.LastUsedTicks) < cutoffTicks && entry.Semaphore.CurrentCount == 1)
            {
                _locks.TryRemove(new KeyValuePair<string, GateEntry>(key, entry));
            }
        }
    }
}

public sealed class WalletLedgerService(
    AppDbContext db,
    TimeProvider timeProvider,
    WalletConcurrencyGate gate) : IWalletLedgerService
{
    private const int MaxConcurrencyRetries = 3;

    public async Task<WalletSnapshotDto?> GetWalletAsync(string userId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId)) return null;

        var userGate = gate.GetUserGate(userId);
        await userGate.WaitAsync(ct);
        try
        {
            var wallet = await GetOrCreateWalletAsync(userId, ct);
            return wallet is null ? null : MapWallet(wallet);
        }
        finally
        {
            userGate.Release();
        }
    }

    public async Task<WalletLedgerResponse?> GetLedgerAsync(
        string userId,
        int limit = 50,
        string? currency = null,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId)) return null;

        var clampedLimit = Math.Clamp(limit, 1, 200);
        var normalizedCurrency = string.IsNullOrWhiteSpace(currency) ? null : WalletCurrencies.Normalize(currency);

        var walletDto = await GetWalletAsync(userId, ct);
        if (walletDto is null) return null;

        var query = db.WalletTransactions
            .AsNoTracking()
            .Where(t => t.UserId == userId);

        if (normalizedCurrency is not null)
        {
            query = query.Where(t => t.Currency == normalizedCurrency);
        }

        var transactions = await query
            .OrderByDescending(t => t.CreatedAtUtc)
            .ThenByDescending(t => t.Id)
            .Take(clampedLimit)
            .Select(t => new WalletTransactionDto(
                t.Id,
                t.UserId,
                t.Currency,
                t.Direction,
                t.Amount,
                t.SignedDelta,
                t.BalanceAfter,
                t.IdempotencyKey,
                t.Reason,
                t.ReferenceId,
                t.CreatedAtUtc))
            .ToListAsync(ct);

        return new WalletLedgerResponse(walletDto, transactions);
    }

    public Task<WalletMutationResult> CreditAsync(
        string userId,
        string currency,
        int amount,
        string idempotencyKey,
        string reason,
        string? referenceId = null,
        CancellationToken ct = default) =>
        MutateAsync(userId, currency, "credit", amount, idempotencyKey, reason, referenceId, ct);

    public Task<WalletMutationResult> DebitAsync(
        string userId,
        string currency,
        int amount,
        string idempotencyKey,
        string reason,
        string? referenceId = null,
        CancellationToken ct = default) =>
        MutateAsync(userId, currency, "debit", amount, idempotencyKey, reason, referenceId, ct);

    private async Task<WalletMutationResult> MutateAsync(
        string userId,
        string currency,
        string direction,
        int amount,
        string idempotencyKey,
        string reason,
        string? referenceId,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return Fail(WalletMutationError.InvalidInput, ApiText.Get("wallet.invalid_user_id"));

        var normalizedCurrency = WalletCurrencies.Normalize(currency);
        if (normalizedCurrency is null)
            return Fail(WalletMutationError.InvalidInput, ApiText.Get("wallet.invalid_currency"));

        if (amount <= 0)
            return Fail(WalletMutationError.InvalidInput, ApiText.Get("wallet.positive_amount_required"));

        var trimmedKey = idempotencyKey?.Trim();
        if (string.IsNullOrWhiteSpace(trimmedKey) || trimmedKey.Length > 128)
            return Fail(WalletMutationError.InvalidInput, ApiText.Get("wallet.idempotency_required"));

        var trimmedReason = reason?.Trim();
        if (string.IsNullOrWhiteSpace(trimmedReason) || trimmedReason.Length > 128)
            return Fail(WalletMutationError.InvalidInput, ApiText.Get("wallet.reason_required"));

        var trimmedRef = string.IsNullOrWhiteSpace(referenceId) ? null : referenceId.Trim();
        if (trimmedRef is not null && trimmedRef.Length > 128)
            return Fail(WalletMutationError.InvalidInput, ApiText.Get("wallet.reference_too_long"));

        var userGate = gate.GetUserGate(userId);
        await userGate.WaitAsync(ct);
        try
        {
            for (var attempt = 0; attempt < MaxConcurrencyRetries; attempt++)
            {
                var existingTx = await db.WalletTransactions
                    .AsNoTracking()
                    .FirstOrDefaultAsync(t => t.IdempotencyKey == trimmedKey, ct);

                if (existingTx is not null)
                {
                    return await HandleExistingIdempotencyAsync(existingTx, userId, normalizedCurrency, direction, amount, ct);
                }

                var user = await db.Users
                    .Include(u => u.Profile)
                    .Include(u => u.Wallet)
                    .FirstOrDefaultAsync(u => u.Id == userId, ct);

                if (user is null)
                    return Fail(WalletMutationError.UserNotFound, ApiText.Get("wallet.user_not_found"));

                var now = timeProvider.GetUtcNow().UtcDateTime;
                var wallet = user.Wallet;
                if (wallet is null)
                {
                    wallet = new WalletEntity
                    {
                        UserId = user.Id,
                        TreasuryGold = user.Profile?.TreasuryGold ?? 0,
                        FarrahGems = user.Profile?.FarrahGems ?? 0,
                        RowVersion = 1,
                        UpdatedAtUtc = now
                    };
                    db.Wallets.Add(wallet);
                }

                var currentBalance = normalizedCurrency == WalletCurrencies.TreasuryGold
                    ? wallet.TreasuryGold
                    : wallet.FarrahGems;

                int newBalance;
                int signedDelta;

                if (direction == "credit")
                {
                    try
                    {
                        newBalance = checked(currentBalance + amount);
                    }
                    catch (OverflowException)
                    {
                        return Fail(WalletMutationError.InvalidInput, ApiText.Get("wallet.amount_exceeds_max"));
                    }
                    signedDelta = amount;
                }
                else
                {
                    if (currentBalance < amount)
                    {
                        var currencyFa = ApiText.Get(normalizedCurrency == WalletCurrencies.TreasuryGold ? "defaults.currency_gold" : "defaults.currency_gems");
                        return Fail(WalletMutationError.InsufficientBalance, ApiText.Format("wallet.insufficient_balance", currencyFa));
                    }
                    newBalance = currentBalance - amount;
                    signedDelta = -amount;
                }

                if (normalizedCurrency == WalletCurrencies.TreasuryGold)
                    wallet.TreasuryGold = newBalance;
                else
                    wallet.FarrahGems = newBalance;

                wallet.RowVersion++;
                wallet.UpdatedAtUtc = now;

                if (user.Profile is not null)
                {
                    user.Profile.TreasuryGold = wallet.TreasuryGold;
                    user.Profile.FarrahGems = wallet.FarrahGems;
                    user.Profile.UpdatedAtUtc = now;
                }

                var tx = new WalletTransactionEntity
                {
                    UserId = user.Id,
                    Currency = normalizedCurrency,
                    Direction = direction,
                    Amount = amount,
                    SignedDelta = signedDelta,
                    BalanceAfter = newBalance,
                    IdempotencyKey = trimmedKey,
                    Reason = trimmedReason,
                    ReferenceId = trimmedRef,
                    CreatedAtUtc = now
                };
                db.WalletTransactions.Add(tx);

                try
                {
                    await db.SaveChangesAsync(ct);
                    return new WalletMutationResult(
                        WalletMutationError.None,
                        null,
                        WasDuplicate: false,
                        MapWallet(wallet),
                        MapTransaction(tx));
                }
                catch (DbUpdateConcurrencyException)
                {
                    db.ChangeTracker.Clear();
                }
                catch (DbUpdateException)
                {
                    db.ChangeTracker.Clear();
                    var racedTx = await db.WalletTransactions
                        .AsNoTracking()
                        .FirstOrDefaultAsync(t => t.IdempotencyKey == trimmedKey, ct);
                    if (racedTx is not null)
                    {
                        return await HandleExistingIdempotencyAsync(racedTx, userId, normalizedCurrency, direction, amount, ct);
                    }
                    throw;
                }
            }

            return Fail(WalletMutationError.ConcurrencyConflict, ApiText.Get("wallet.concurrency_conflict"));
        }
        finally
        {
            userGate.Release();
        }
    }

    private async Task<WalletMutationResult> HandleExistingIdempotencyAsync(
        WalletTransactionEntity existingTx,
        string userId,
        string currency,
        string direction,
        int amount,
        CancellationToken ct)
    {
        if (!string.Equals(existingTx.UserId, userId, StringComparison.Ordinal) ||
            !string.Equals(existingTx.Currency, currency, StringComparison.Ordinal) ||
            !string.Equals(existingTx.Direction, direction, StringComparison.Ordinal) ||
            existingTx.Amount != amount)
        {
            return Fail(WalletMutationError.IdempotencyConflict, ApiText.Get("wallet.idempotency_conflict"));
        }

        var wallet = await GetOrCreateWalletAsync(userId, ct);
        return new WalletMutationResult(
            WalletMutationError.None,
            null,
            WasDuplicate: true,
            wallet is null ? null : MapWallet(wallet),
            MapTransaction(existingTx));
    }

    private async Task<WalletEntity?> GetOrCreateWalletAsync(string userId, CancellationToken ct)
    {
        var wallet = await db.Wallets.FirstOrDefaultAsync(w => w.UserId == userId, ct);
        if (wallet is not null) return wallet;

        var user = await db.Users
            .Include(u => u.Profile)
            .FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null) return null;

        var now = timeProvider.GetUtcNow().UtcDateTime;
        wallet = new WalletEntity
        {
            UserId = user.Id,
            TreasuryGold = user.Profile?.TreasuryGold ?? 0,
            FarrahGems = user.Profile?.FarrahGems ?? 0,
            RowVersion = 1,
            UpdatedAtUtc = now
        };
        db.Wallets.Add(wallet);
        await db.SaveChangesAsync(ct);
        return wallet;
    }

    private static WalletMutationResult Fail(WalletMutationError error, string message) =>
        new(error, message, WasDuplicate: false, Wallet: null, Transaction: null);

    private static WalletSnapshotDto MapWallet(WalletEntity w) =>
        new(w.UserId, w.TreasuryGold, w.FarrahGems, w.RowVersion, w.UpdatedAtUtc);

    private static WalletTransactionDto MapTransaction(WalletTransactionEntity t) =>
        new(t.Id, t.UserId, t.Currency, t.Direction, t.Amount, t.SignedDelta, t.BalanceAfter, t.IdempotencyKey, t.Reason, t.ReferenceId, t.CreatedAtUtc);
}
