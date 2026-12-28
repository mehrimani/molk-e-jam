using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace MolkEJam.Api.Tests;

public sealed class WalletLedgerIntegrationTests : IClassFixture<ApiTestFactory>
{
    private readonly ApiTestFactory _factory;
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public WalletLedgerIntegrationTests(ApiTestFactory factory)
    {
        _factory = factory;
    }

    private async Task<(HttpClient Client, string UserId)> CreateAuthenticatedClientAsync()
    {
        var client = _factory.CreateClient();
        var deviceId = $"wallet-dev-{Guid.NewGuid():N}";
        var loginResp = await client.PostAsJsonAsync("/api/auth/guest", new { deviceId, displayName = "پهلوانِ خزانه" });
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);

        var login = await loginResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var userId = login.GetProperty("userId").GetString()!;
        var token = login.GetProperty("accessToken").GetString()!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return (client, userId);
    }

    [Fact]
    public async Task Wallet_RequiresAuth_StartsAtZero_AndAtomicCreditUpdatesWalletProfileAndImmutableLedger()
    {
        using var anonClient = _factory.CreateClient();
        var unauthResp = await anonClient.GetAsync("/api/wallet");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthResp.StatusCode);

        var (client, userId) = await CreateAuthenticatedClientAsync();
        using var _ = client;

        // 1. Initial wallet starts at 0 for both currencies
        var initialResp = await client.GetAsync("/api/wallet");
        Assert.Equal(HttpStatusCode.OK, initialResp.StatusCode);
        var initial = await initialResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(userId, initial.GetProperty("userId").GetString());
        Assert.Equal(0, initial.GetProperty("treasuryGold").GetInt32());
        Assert.Equal(0, initial.GetProperty("farrahGems").GetInt32());

        // 2. Credit زرِ خزانه (treasury_gold)
        var goldKey = $"match-reward-{Guid.NewGuid():N}";
        var goldCreditResp = await client.PostAsJsonAsync("/api/wallet/credit", new
        {
            currency = "treasury_gold",
            amount = 350,
            idempotencyKey = goldKey,
            reason = "match_reward",
            referenceId = "match-101"
        });
        Assert.Equal(HttpStatusCode.OK, goldCreditResp.StatusCode);
        var goldCredit = await goldCreditResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.False(goldCredit.GetProperty("wasDuplicate").GetBoolean());
        Assert.Equal(350, goldCredit.GetProperty("wallet").GetProperty("treasuryGold").GetInt32());
        Assert.Equal(0, goldCredit.GetProperty("wallet").GetProperty("farrahGems").GetInt32());
        Assert.Equal(350, goldCredit.GetProperty("transaction").GetProperty("balanceAfter").GetInt32());
        Assert.Equal(350, goldCredit.GetProperty("transaction").GetProperty("signedDelta").GetInt32());
        Assert.Equal("match_reward", goldCredit.GetProperty("transaction").GetProperty("reason").GetString());
        Assert.Equal("match-101", goldCredit.GetProperty("transaction").GetProperty("referenceId").GetString());

        // 3. Credit گوهرِ فَرّه (farrah_gems)
        var gemKey = $"achievement-{Guid.NewGuid():N}";
        var gemCreditResp = await client.PostAsJsonAsync("/api/wallet/credit", new
        {
            currency = "farrah_gems",
            amount = 45,
            idempotencyKey = gemKey,
            reason = "achievement_reward",
            referenceId = "ach-7"
        });
        Assert.Equal(HttpStatusCode.OK, gemCreditResp.StatusCode);
        var gemCredit = await gemCreditResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(350, gemCredit.GetProperty("wallet").GetProperty("treasuryGold").GetInt32());
        Assert.Equal(45, gemCredit.GetProperty("wallet").GetProperty("farrahGems").GetInt32());

        // 4. Profile /api/profile/me stays synced with wallet balances
        var meResp = await client.GetAsync("/api/profile/me");
        Assert.Equal(HttpStatusCode.OK, meResp.StatusCode);
        var me = await meResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(350, me.GetProperty("treasuryGold").GetInt32());
        Assert.Equal(45, me.GetProperty("farrahGems").GetInt32());

        // 5. Immutable ledger lists both transactions
        var ledgerResp = await client.GetAsync("/api/wallet/transactions?limit=20");
        Assert.Equal(HttpStatusCode.OK, ledgerResp.StatusCode);
        var ledger = await ledgerResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(350, ledger.GetProperty("wallet").GetProperty("treasuryGold").GetInt32());
        Assert.Equal(45, ledger.GetProperty("wallet").GetProperty("farrahGems").GetInt32());
        var txs = ledger.GetProperty("transactions").EnumerateArray().ToList();
        Assert.Equal(2, txs.Count);
        Assert.Contains(txs, t => t.GetProperty("idempotencyKey").GetString() == goldKey && t.GetProperty("currency").GetString() == "treasury_gold");
        Assert.Contains(txs, t => t.GetProperty("idempotencyKey").GetString() == gemKey && t.GetProperty("currency").GetString() == "farrah_gems");
    }

    [Fact]
    public async Task Wallet_DuplicateIdempotencyKey_IsNoOpForCreditAndDebit_AndRejectsMismatchedReuse()
    {
        var (client, _) = await CreateAuthenticatedClientAsync();
        using var _ = client;

        var creditKey = $"credit-{Guid.NewGuid():N}";
        var creditBody = new
        {
            currency = "treasury_gold",
            amount = 500,
            idempotencyKey = creditKey,
            reason = "daily_khan",
            referenceId = "khan-1"
        };

        var firstCredit = await client.PostAsJsonAsync("/api/wallet/credit", creditBody);
        Assert.Equal(HttpStatusCode.OK, firstCredit.StatusCode);
        var firstPayload = await firstCredit.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.False(firstPayload.GetProperty("wasDuplicate").GetBoolean());
        var rowVersionAfterCredit = firstPayload.GetProperty("wallet").GetProperty("rowVersion").GetInt64();

        // Replay same credit key -> no-op
        var replayCredit = await client.PostAsJsonAsync("/api/wallet/credit", creditBody);
        Assert.Equal(HttpStatusCode.OK, replayCredit.StatusCode);
        var replayPayload = await replayCredit.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.True(replayPayload.GetProperty("wasDuplicate").GetBoolean());
        Assert.Equal(500, replayPayload.GetProperty("wallet").GetProperty("treasuryGold").GetInt32());
        Assert.Equal(rowVersionAfterCredit, replayPayload.GetProperty("wallet").GetProperty("rowVersion").GetInt64());

        // Debit and replay debit key -> no-op
        var debitKey = $"debit-{Guid.NewGuid():N}";
        var debitBody = new
        {
            currency = "treasury_gold",
            amount = 120,
            idempotencyKey = debitKey,
            reason = "shop_cosmetic",
            referenceId = "item-42"
        };

        var firstDebit = await client.PostAsJsonAsync("/api/wallet/debit", debitBody);
        Assert.Equal(HttpStatusCode.OK, firstDebit.StatusCode);
        var firstDebitPayload = await firstDebit.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.False(firstDebitPayload.GetProperty("wasDuplicate").GetBoolean());
        Assert.Equal(380, firstDebitPayload.GetProperty("wallet").GetProperty("treasuryGold").GetInt32());
        Assert.Equal(-120, firstDebitPayload.GetProperty("transaction").GetProperty("signedDelta").GetInt32());

        var replayDebit = await client.PostAsJsonAsync("/api/wallet/debit", debitBody);
        Assert.Equal(HttpStatusCode.OK, replayDebit.StatusCode);
        var replayDebitPayload = await replayDebit.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.True(replayDebitPayload.GetProperty("wasDuplicate").GetBoolean());
        Assert.Equal(380, replayDebitPayload.GetProperty("wallet").GetProperty("treasuryGold").GetInt32());

        // Reusing same key with different amount -> 409 Conflict
        var mismatchResp = await client.PostAsJsonAsync("/api/wallet/credit", new
        {
            currency = "treasury_gold",
            amount = 999,
            idempotencyKey = creditKey,
            reason = "daily_khan"
        });
        Assert.Equal(HttpStatusCode.Conflict, mismatchResp.StatusCode);

        // Reusing same key from a different user -> 409 Conflict
        var (otherClient, _) = await CreateAuthenticatedClientAsync();
        using var _other = otherClient;
        var crossUserResp = await otherClient.PostAsJsonAsync("/api/wallet/credit", creditBody);
        Assert.Equal(HttpStatusCode.Conflict, crossUserResp.StatusCode);

        // Invalid input validation -> 400 BadRequest
        var zeroAmountResp = await client.PostAsJsonAsync("/api/wallet/credit", new
        {
            currency = "treasury_gold",
            amount = 0,
            idempotencyKey = $"zero-{Guid.NewGuid():N}",
            reason = "invalid"
        });
        Assert.Equal(HttpStatusCode.BadRequest, zeroAmountResp.StatusCode);

        var badCurrencyResp = await client.PostAsJsonAsync("/api/wallet/credit", new
        {
            currency = "kiani_gold",
            amount = 10,
            idempotencyKey = $"badcur-{Guid.NewGuid():N}",
            reason = "invalid"
        });
        Assert.Equal(HttpStatusCode.BadRequest, badCurrencyResp.StatusCode);

        // Exactly 2 immutable entries in ledger
        var ledgerResp = await client.GetAsync("/api/wallet/transactions");
        var ledger = await ledgerResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(2, ledger.GetProperty("transactions").GetArrayLength());
    }

    [Fact]
    public async Task Wallet_InsufficientBalanceRejected_AndParallelDebitsNeverGoNegative()
    {
        var (client, _) = await CreateAuthenticatedClientAsync();
        using var _ = client;

        // Seed 100 زرِ خزانه and 10 گوهرِ فَرّه
        var seedGold = await client.PostAsJsonAsync("/api/wallet/credit", new
        {
            currency = "treasury_gold",
            amount = 100,
            idempotencyKey = $"seed-gold-{Guid.NewGuid():N}",
            reason = "match_reward"
        });
        Assert.Equal(HttpStatusCode.OK, seedGold.StatusCode);

        var seedGems = await client.PostAsJsonAsync("/api/wallet/credit", new
        {
            currency = "farrah_gems",
            amount = 10,
            idempotencyKey = $"seed-gems-{Guid.NewGuid():N}",
            reason = "league_promotion"
        });
        Assert.Equal(HttpStatusCode.OK, seedGems.StatusCode);

        // Overdraft rejected for both currencies
        var goldOverdraft = await client.PostAsJsonAsync("/api/wallet/debit", new
        {
            currency = "treasury_gold",
            amount = 101,
            idempotencyKey = $"overdraft-gold-{Guid.NewGuid():N}",
            reason = "shop_purchase"
        });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, goldOverdraft.StatusCode);
        var goldErr = await goldOverdraft.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("insufficient_balance", goldErr.GetProperty("code").GetString());

        var gemOverdraft = await client.PostAsJsonAsync("/api/wallet/debit", new
        {
            currency = "farrah_gems",
            amount = 11,
            idempotencyKey = $"overdraft-gem-{Guid.NewGuid():N}",
            reason = "chest_speedup"
        });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, gemOverdraft.StatusCode);

        // 10 parallel debits of 30 زرِ خزانه against 100 balance -> exactly 3 succeed (90), 7 fail, balance = 10
        var debitTasks = Enumerable.Range(0, 10).Select(i =>
            client.PostAsJsonAsync("/api/wallet/debit", new
            {
                currency = "treasury_gold",
                amount = 30,
                idempotencyKey = $"parallel-debit-{i}-{Guid.NewGuid():N}",
                reason = "concurrent_test",
                referenceId = $"req-{i}"
            })).ToArray();

        var responses = await Task.WhenAll(debitTasks);
        var succeeded = responses.Count(r => r.StatusCode == HttpStatusCode.OK);
        var rejected = responses.Count(r => r.StatusCode == HttpStatusCode.UnprocessableEntity);

        Assert.Equal(3, succeeded);
        Assert.Equal(7, rejected);

        var walletResp = await client.GetAsync("/api/wallet");
        Assert.Equal(HttpStatusCode.OK, walletResp.StatusCode);
        var wallet = await walletResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(10, wallet.GetProperty("treasuryGold").GetInt32());
        Assert.Equal(10, wallet.GetProperty("farrahGems").GetInt32());

        // Filter ledger by treasury_gold -> 1 seed credit + 3 successful debits = 4
        var goldLedgerResp = await client.GetAsync("/api/wallet/transactions?currency=treasury_gold");
        Assert.Equal(HttpStatusCode.OK, goldLedgerResp.StatusCode);
        var goldLedger = await goldLedgerResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(4, goldLedger.GetProperty("transactions").GetArrayLength());
    }
}
