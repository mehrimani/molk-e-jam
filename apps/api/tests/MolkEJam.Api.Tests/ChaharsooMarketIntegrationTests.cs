using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace MolkEJam.Api.Tests;

public sealed class ChaharsooMarketIntegrationTests : IAsyncLifetime
{
    private ApiTestFactory _factory = null!;
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public Task InitializeAsync()
    {
        _factory = new ApiTestFactory();
        return Task.CompletedTask;
    }

    public Task DisposeAsync()
    {
        _factory.Dispose();
        return Task.CompletedTask;
    }

    private async Task<(HttpClient Client, string UserId, string AccessToken)> CreateGuestWithFourStartersAsync(
        string displayName = "پهلوانِ چارسو")
    {
        var client = _factory.CreateClient();
        var deviceId = $"market-dev-{Guid.NewGuid():N}";
        var loginResp = await client.PostAsJsonAsync("/api/auth/guest", new { deviceId, displayName });
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);

        var login = await loginResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var userId = login.GetProperty("userId").GetString()!;
        var token = login.GetProperty("accessToken").GetString()!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var starterResp = await client.PostAsJsonAsync("/api/profile/starter-heroes", new
        {
            heroIds = new[] { "rakhsh", "simurgh", "gorz", "kaveh" }
        });
        Assert.Equal(HttpStatusCode.OK, starterResp.StatusCode);

        return (client, userId, token);
    }

    [Fact]
    public async Task GetMarket_ReturnsThreeSections_SixUnownedHeroes_FourDailyRotatingCosmetics_GemPacksAndRoyalPass()
    {
        using var anonClient = _factory.CreateClient();
        var unauthResp = await anonClient.GetAsync("/api/market");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthResp.StatusCode);

        var (client, _, _) = await CreateGuestWithFourStartersAsync();
        using var _ = client;

        var resp = await client.GetAsync("/api/market");
        Assert.Equal(HttpStatusCode.OK, resp.StatusCode);
        var market = await resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);

        // Section (a): 6 unowned heroes — real-money-only direct SKUs with IRR and USD pricing
        var heroes = market.GetProperty("heroes").EnumerateArray().ToList();
        Assert.Equal(6, heroes.Count);
        foreach (var hero in heroes)
        {
            Assert.True(hero.GetProperty("realMoneyOnly").GetBoolean());
            Assert.True(hero.GetProperty("priceIrr").GetInt64() > 0);
            Assert.True(hero.GetProperty("priceUsd").GetDecimal() > 0m);
            var tokenId = hero.GetProperty("tokenId").GetString()!;
            Assert.DoesNotContain(tokenId, new[] { "rakhsh", "simurgh", "gorz", "kaveh" });
        }

        // Section (b): 4 daily rotating cosmetics purchasable with treasury_gold or farrah_gems
        var day1Daily = market.GetProperty("dailyCosmetics").EnumerateArray().ToList();
        Assert.Equal(4, day1Daily.Count);
        var day1Ids = day1Daily.Select(c => c.GetProperty("cosmeticId").GetString()!).ToHashSet(StringComparer.Ordinal);
        Assert.Equal(4, day1Ids.Count);
        foreach (var item in day1Daily)
        {
            var currency = item.GetProperty("currency").GetString()!;
            Assert.Contains(currency, new[] { "treasury_gold", "farrah_gems" });
            Assert.True(item.GetProperty("price").GetInt32() > 0);
        }

        // Section (c): Gem packs & Royal Pass SKU with IRR and USD pricing
        var gemPacks = market.GetProperty("gemPacks").EnumerateArray().ToList();
        Assert.True(gemPacks.Count >= 3);
        foreach (var pack in gemPacks)
        {
            Assert.True(pack.GetProperty("gemAmount").GetInt32() > 0);
            Assert.True(pack.GetProperty("priceIrr").GetInt64() > 0);
            Assert.True(pack.GetProperty("priceUsd").GetDecimal() > 0m);
        }

        var royalPass = market.GetProperty("royalPass");
        Assert.Equal("royal_pass_s1", royalPass.GetProperty("skuId").GetString());
        Assert.True(royalPass.GetProperty("priceIrr").GetInt64() > 0);
        Assert.True(royalPass.GetProperty("priceUsd").GetDecimal() > 0m);

        // Advance TimeProvider by 24h -> daily showcase rotates to a new set of 4 cosmetics
        _factory.FakeTime.Advance(TimeSpan.FromHours(24));
        var day2Market = await client.GetFromJsonAsync<JsonElement>("/api/market", JsonOpts);
        var day2Ids = day2Market.GetProperty("dailyCosmetics")
            .EnumerateArray()
            .Select(c => c.GetProperty("cosmeticId").GetString()!)
            .ToHashSet(StringComparer.Ordinal);
        Assert.Equal(4, day2Ids.Count);
        Assert.NotEqual(day1Ids, day2Ids);
    }

    [Fact]
    public async Task RealMoneyIap_AsUnlinkedGuest_Returns403AccountLinkRequired_UntilLinkedToOtpOrOAuth()
    {
        var (client, _, _) = await CreateGuestWithFourStartersAsync();
        using var _ = client;

        // 1. Initiate as Guest -> 403 account_link_required
        var initGuestResp = await client.PostAsJsonAsync("/api/market/iap/initiate", new
        {
            skuId = "hero_jam",
            provider = "zarinpal",
            currency = "IRR"
        });
        Assert.Equal(HttpStatusCode.Forbidden, initGuestResp.StatusCode);
        var initGuestErr = await initGuestResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("account_link_required", initGuestErr.GetProperty("code").GetString());

        // 2. Verify as Guest -> 403 account_link_required
        var verifyGuestResp = await client.PostAsJsonAsync("/api/market/iap/verify", new
        {
            skuId = "hero_jam",
            provider = "zarinpal",
            currency = "IRR",
            externalReceiptId = "rcpt-guest-blocked-1",
            receiptToken = "valid-token"
        });
        Assert.Equal(HttpStatusCode.Forbidden, verifyGuestResp.StatusCode);
        var verifyGuestErr = await verifyGuestResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("account_link_required", verifyGuestErr.GetProperty("code").GetString());

        // 3. Link Guest account via Mobile OTP
        var phone = "09123456789";
        var otpReqResp = await client.PostAsJsonAsync("/api/auth/otp/request", new { phoneNumber = phone });
        Assert.Equal(HttpStatusCode.OK, otpReqResp.StatusCode);
        var code = _factory.FakeOtp.GetLastCode("+989123456789") ?? _factory.FakeOtp.GetLastCode(phone);
        Assert.False(string.IsNullOrWhiteSpace(code));

        var otpVerifyResp = await client.PostAsJsonAsync("/api/auth/otp/verify", new { phoneNumber = phone, code });
        Assert.Equal(HttpStatusCode.OK, otpVerifyResp.StatusCode);
        var upgradedAuth = await otpVerifyResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", upgradedAuth.GetProperty("accessToken").GetString()!);

        // 4. Now IAP initiate succeeds
        var initLinkedResp = await client.PostAsJsonAsync("/api/market/iap/initiate", new
        {
            skuId = "hero_jam",
            provider = "zarinpal",
            currency = "IRR"
        });
        Assert.Equal(HttpStatusCode.OK, initLinkedResp.StatusCode);
        var initLinked = await initLinkedResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("hero_jam", initLinked.GetProperty("skuId").GetString());
        Assert.Equal("zarinpal", initLinked.GetProperty("provider").GetString());
        Assert.Equal("IRR", initLinked.GetProperty("currency").GetString());
        Assert.False(string.IsNullOrWhiteSpace(initLinked.GetProperty("checkoutToken").GetString()));
        Assert.False(string.IsNullOrWhiteSpace(initLinked.GetProperty("checkoutUrl").GetString()));
    }

    [Fact]
    public async Task HeroPurchase_RejectedWithVirtualCurrency_OnlyUnlockedViaVerifiedIapReceipt_AndIdempotentOnReplay()
    {
        var (client, _, _) = await CreateGuestWithFourStartersAsync();
        using var _ = client;

        // Link Guest via Google OAuth
        var linkResp = await client.PostAsJsonAsync("/api/auth/link/oauth", new
        {
            provider = "google",
            idToken = $"google-sub-{Guid.NewGuid():N}"
        });
        Assert.Equal(HttpStatusCode.OK, linkResp.StatusCode);
        var linkedAuth = await linkResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", linkedAuth.GetProperty("accessToken").GetString()!);

        // Credit virtual currencies to prove hero STILL cannot be bought with gold or gems
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/wallet/credit", new
        {
            currency = "treasury_gold",
            amount = 50000,
            idempotencyKey = "seed-gold-hero-test",
            reason = "test_seed"
        })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/wallet/credit", new
        {
            currency = "farrah_gems",
            amount = 5000,
            idempotencyKey = "seed-gems-hero-test",
            reason = "test_seed"
        })).StatusCode);

        // 1. Attempting to buy hero via virtual currency purchase endpoint must fail
        var virtualHeroResp = await client.PostAsJsonAsync("/api/market/purchase", new
        {
            itemId = "hero_jam",
            idempotencyKey = "try-buy-hero-virtual-1"
        });
        Assert.Equal(HttpStatusCode.Forbidden, virtualHeroResp.StatusCode);
        var virtualHeroErr = await virtualHeroResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("hero_real_money_only", virtualHeroErr.GetProperty("code").GetString());

        // 2. Invalid IAP receipt fails verification and does NOT unlock hero
        _factory.FakePayment.ConfigureReceipt("rcpt-bad-1", verified: false, errorCode: "payment_verification_failed", errorMessage: "رسید جعلی است.");
        var badVerifyResp = await client.PostAsJsonAsync("/api/market/iap/verify", new
        {
            skuId = "hero_jam",
            provider = "cafebazaar",
            currency = "IRR",
            externalReceiptId = "rcpt-bad-1",
            receiptToken = "bad-token"
        });
        Assert.Equal(HttpStatusCode.BadRequest, badVerifyResp.StatusCode);

        // 3. Valid IAP receipt unlocks hero "jam" on PlayerProfileEntity.UnlockedHeroesJson
        _factory.FakePayment.ConfigureReceipt("rcpt-hero-jam-001", verified: true, skuId: "hero_jam", provider: "cafebazaar", currency: "IRR", amount: 490_000m);
        var okVerifyResp = await client.PostAsJsonAsync("/api/market/iap/verify", new
        {
            skuId = "hero_jam",
            provider = "cafebazaar",
            currency = "IRR",
            externalReceiptId = "rcpt-hero-jam-001",
            receiptToken = "ok-bazaar-token"
        });
        Assert.Equal(HttpStatusCode.OK, okVerifyResp.StatusCode);
        var verifyBody = await okVerifyResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.False(verifyBody.GetProperty("wasDuplicate").GetBoolean());
        Assert.Equal("jam", verifyBody.GetProperty("unlockedHeroId").GetString());

        // Profile now contains "jam" in unlockedHeroIds (5 total)
        var profile = await client.GetFromJsonAsync<JsonElement>("/api/profile/me", JsonOpts);
        var unlockedHeroes = profile.GetProperty("unlockedHeroIds").EnumerateArray().Select(e => e.GetString()!).ToList();
        Assert.Contains("jam", unlockedHeroes);
        Assert.Equal(5, unlockedHeroes.Count);

        // Market now shows 5 unowned heroes (down from 6)
        var marketAfter = await client.GetFromJsonAsync<JsonElement>("/api/market", JsonOpts);
        Assert.Equal(5, marketAfter.GetProperty("heroes").GetArrayLength());

        // 4. Replaying same externalReceiptId is idempotent (no duplicate credit/error)
        var replayResp = await client.PostAsJsonAsync("/api/market/iap/verify", new
        {
            skuId = "hero_jam",
            provider = "cafebazaar",
            currency = "IRR",
            externalReceiptId = "rcpt-hero-jam-001",
            receiptToken = "ok-bazaar-token"
        });
        Assert.Equal(HttpStatusCode.OK, replayResp.StatusCode);
        var replayBody = await replayResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.True(replayBody.GetProperty("wasDuplicate").GetBoolean());

        // 5. Gem pack IAP credits FarrahGems once and is idempotent on replay
        _factory.FakePayment.ConfigureReceipt("rcpt-gems-350-001", verified: true, skuId: "gems_350", provider: "google_play", currency: "USD", amount: 2.99m);
        var gemVerify1 = await client.PostAsJsonAsync("/api/market/iap/verify", new
        {
            skuId = "gems_350",
            provider = "google_play",
            currency = "USD",
            externalReceiptId = "rcpt-gems-350-001",
            receiptToken = "ok-gplay-token"
        });
        Assert.Equal(HttpStatusCode.OK, gemVerify1.StatusCode);
        var gemBody1 = await gemVerify1.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.False(gemBody1.GetProperty("wasDuplicate").GetBoolean());
        Assert.Equal(5350, gemBody1.GetProperty("wallet").GetProperty("farrahGems").GetInt32());

        var gemVerify2 = await client.PostAsJsonAsync("/api/market/iap/verify", new
        {
            skuId = "gems_350",
            provider = "google_play",
            currency = "USD",
            externalReceiptId = "rcpt-gems-350-001",
            receiptToken = "ok-gplay-token"
        });
        Assert.Equal(HttpStatusCode.OK, gemVerify2.StatusCode);
        var gemBody2 = await gemVerify2.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.True(gemBody2.GetProperty("wasDuplicate").GetBoolean());
        Assert.Equal(5350, gemBody2.GetProperty("wallet").GetProperty("farrahGems").GetInt32());
    }

    [Fact]
    public async Task DailyCosmeticPurchase_DebitsWalletIdempotently_AndGrantsCosmeticInTreasury()
    {
        var (client, _, _) = await CreateGuestWithFourStartersAsync();
        using var _ = client;

        var market = await client.GetFromJsonAsync<JsonElement>("/api/market", JsonOpts);
        var daily = market.GetProperty("dailyCosmetics").EnumerateArray().ToList();
        var goldOffer = daily.First(i => i.GetProperty("currency").GetString() == "treasury_gold");
        var gemOffer = daily.First(i => i.GetProperty("currency").GetString() == "farrah_gems");

        var goldCosmeticId = goldOffer.GetProperty("cosmeticId").GetString()!;
        var goldPrice = goldOffer.GetProperty("price").GetInt32();
        var gemCosmeticId = gemOffer.GetProperty("cosmeticId").GetString()!;
        var gemPrice = gemOffer.GetProperty("price").GetInt32();

        // 1. Insufficient balance returns 422
        var insufficientResp = await client.PostAsJsonAsync("/api/market/purchase", new
        {
            itemId = goldCosmeticId,
            idempotencyKey = "daily-buy-insufficient-1"
        });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, insufficientResp.StatusCode);
        var insufficientErr = await insufficientResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("insufficient_balance", insufficientErr.GetProperty("code").GetString());

        // 2. Seed wallet with gold and gems
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/wallet/credit", new
        {
            currency = "treasury_gold",
            amount = 5000,
            idempotencyKey = "seed-daily-gold",
            reason = "test_seed"
        })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/wallet/credit", new
        {
            currency = "farrah_gems",
            amount = 1000,
            idempotencyKey = "seed-daily-gems",
            reason = "test_seed"
        })).StatusCode);

        // 3. Purchase gold cosmetic
        var buyGoldResp = await client.PostAsJsonAsync("/api/market/purchase", new
        {
            itemId = goldCosmeticId,
            idempotencyKey = "daily-buy-gold-1"
        });
        Assert.Equal(HttpStatusCode.OK, buyGoldResp.StatusCode);
        var buyGoldBody = await buyGoldResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.False(buyGoldBody.GetProperty("wasDuplicate").GetBoolean());
        Assert.Equal(goldCosmeticId, buyGoldBody.GetProperty("cosmeticId").GetString());
        Assert.Equal(5000 - goldPrice, buyGoldBody.GetProperty("wallet").GetProperty("treasuryGold").GetInt32());

        // 4. Idempotent replay with same key does not double-debit
        var buyGoldReplay = await client.PostAsJsonAsync("/api/market/purchase", new
        {
            itemId = goldCosmeticId,
            idempotencyKey = "daily-buy-gold-1"
        });
        Assert.Equal(HttpStatusCode.OK, buyGoldReplay.StatusCode);
        var replayBody = await buyGoldReplay.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.True(replayBody.GetProperty("wasDuplicate").GetBoolean());
        Assert.Equal(5000 - goldPrice, replayBody.GetProperty("wallet").GetProperty("treasuryGold").GetInt32());

        // 5. Buying already-owned cosmetic with a NEW key returns 409 Conflict
        var dupNewKeyResp = await client.PostAsJsonAsync("/api/market/purchase", new
        {
            itemId = goldCosmeticId,
            idempotencyKey = "daily-buy-gold-new-key-2"
        });
        Assert.Equal(HttpStatusCode.Conflict, dupNewKeyResp.StatusCode);

        // 6. Purchase gem cosmetic
        var buyGemResp = await client.PostAsJsonAsync("/api/market/purchase", new
        {
            itemId = gemCosmeticId,
            idempotencyKey = "daily-buy-gem-1"
        });
        Assert.Equal(HttpStatusCode.OK, buyGemResp.StatusCode);
        var buyGemBody = await buyGemResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.False(buyGemBody.GetProperty("wasDuplicate").GetBoolean());
        Assert.Equal(1000 - gemPrice, buyGemBody.GetProperty("wallet").GetProperty("farrahGems").GetInt32());

        // 7. Verify both cosmetics are now owned in GET /api/treasury and GET /api/market
        var treasury = await client.GetFromJsonAsync<JsonElement>("/api/treasury", JsonOpts);
        var ownedCosmetics = treasury.GetProperty("ownedCosmeticIds").EnumerateArray().Select(e => e.GetString()!).ToHashSet();
        Assert.Contains(goldCosmeticId, ownedCosmetics);
        Assert.Contains(gemCosmeticId, ownedCosmetics);

        var refreshedMarket = await client.GetFromJsonAsync<JsonElement>("/api/market", JsonOpts);
        var refreshedDaily = refreshedMarket.GetProperty("dailyCosmetics").EnumerateArray().ToList();
        Assert.True(refreshedDaily.First(i => i.GetProperty("cosmeticId").GetString() == goldCosmeticId).GetProperty("owned").GetBoolean());
        Assert.True(refreshedDaily.First(i => i.GetProperty("cosmeticId").GetString() == gemCosmeticId).GetProperty("owned").GetBoolean());

        // 8. Purchasing an item not in today's daily rotation returns 404
        var notInDailyResp = await client.PostAsJsonAsync("/api/market/purchase", new
        {
            itemId = "non_existent_daily_item",
            idempotencyKey = "daily-buy-invalid-1"
        });
        Assert.Equal(HttpStatusCode.NotFound, notInDailyResp.StatusCode);
    }
}
