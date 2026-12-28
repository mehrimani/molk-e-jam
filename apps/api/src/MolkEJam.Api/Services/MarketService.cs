using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;

public sealed record MarketHeroOfferDto(
    string SkuId,
    string TokenId,
    string HeroId,
    string HeroName,
    string HeroTitle,
    string TokenName,
    string PowerName,
    string PowerDesc,
    string HeroAssetKey,
    bool RealMoneyOnly,
    long PriceIrr,
    decimal PriceUsd
);

public sealed record MarketDailyCosmeticDto(
    string CosmeticId,
    string NameFa,
    string Category,
    string CategoryFa,
    string Rarity,
    string DescriptionFa,
    string PreviewKey,
    string BadgeColor,
    string Currency,
    int Price,
    bool Owned
);

public sealed record MarketGemPackDto(
    string SkuId,
    string TitleFa,
    string SubtitleFa,
    int GemAmount,
    int BonusPercent,
    bool RealMoneyOnly,
    long PriceIrr,
    decimal PriceUsd
);

public sealed record MarketRoyalPassDto(
    string SkuId,
    string TitleFa,
    string SubtitleFa,
    bool RealMoneyOnly,
    long PriceIrr,
    decimal PriceUsd,
    bool Owned
);

public sealed record MarketOverviewDto(
    DateTime ServerNowUtc,
    string DailyRotationDate,
    int SecondsUntilDailyReset,
    bool IsGuest,
    bool AccountLinkRequiredForIap,
    IReadOnlyList<string> SupportedProviders,
    IReadOnlyList<string> OwnedHeroIds,
    IReadOnlyList<MarketHeroOfferDto> Heroes,
    IReadOnlyList<MarketDailyCosmeticDto> DailyCosmetics,
    IReadOnlyList<MarketGemPackDto> GemPacks,
    MarketRoyalPassDto RoyalPass
);

public sealed record MarketPurchaseRequest(
    string ItemId,
    string? IdempotencyKey = null
);

public sealed record MarketPurchaseResponse(
    bool WasDuplicate,
    string CosmeticId,
    string Currency,
    int Price,
    WalletSnapshotDto Wallet
);

public sealed record IapInitiateRequest(
    string SkuId,
    string Provider,
    string Currency
);

public sealed record IapInitiateResponse(
    string SkuId,
    string SkuType,
    string Provider,
    string Currency,
    decimal Amount,
    string CheckoutToken,
    string CheckoutUrl
);

public sealed record IapVerifyRequest(
    string SkuId,
    string Provider,
    string Currency,
    string ExternalReceiptId,
    string ReceiptToken
);

public sealed record IapVerifyResponse(
    bool WasDuplicate,
    string ExternalReceiptId,
    string SkuId,
    string SkuType,
    string Provider,
    string Currency,
    decimal Amount,
    string? UnlockedHeroId,
    int GrantedGems,
    bool RoyalPassUnlocked,
    WalletSnapshotDto? Wallet
);

public enum MarketActionError
{
    None,
    UserNotFound,
    NotFound,
    InvalidInput,
    AccountLinkRequired,
    HeroRealMoneyOnly,
    InsufficientBalance,
    Conflict,
    PaymentVerificationFailed
}

public sealed record MarketActionResult<T>(
    MarketActionError Error,
    string? Code,
    string? ErrorMessage,
    T? Data
);

public interface IMarketService
{
    Task<MarketOverviewDto?> GetMarketAsync(string userId, CancellationToken ct = default);
    Task<MarketActionResult<MarketPurchaseResponse>> PurchaseDailyCosmeticAsync(string userId, MarketPurchaseRequest request, CancellationToken ct = default);
    Task<MarketActionResult<IapInitiateResponse>> InitiateIapAsync(string userId, IapInitiateRequest request, CancellationToken ct = default);
    Task<MarketActionResult<IapVerifyResponse>> VerifyIapAsync(string userId, IapVerifyRequest request, CancellationToken ct = default);
}

public sealed class MarketService(
    AppDbContext db,
    TimeProvider timeProvider,
    IPaymentGateway paymentGateway,
    IWalletLedgerService walletLedger,
    ITreasuryService treasuryService,
    ISeasonService seasonService) : IMarketService
{
    public async Task<MarketOverviewDto?> GetMarketAsync(string userId, CancellationToken ct = default)
    {
        var user = await db.Users
            .AsNoTracking()
            .Include(u => u.Profile)
            .FirstOrDefaultAsync(u => u.Id == userId, ct);

        if (user is null || user.Profile is null)
            return null;

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var nextUtcMidnight = now.Date.AddDays(1);
        var secondsUntilReset = Math.Max(0, (int)Math.Ceiling((nextUtcMidnight - now).TotalSeconds));

        var unlockedHeroes = ParseStringList(user.Profile.UnlockedHeroesJson)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        var unlockedSet = unlockedHeroes.ToHashSet(StringComparer.OrdinalIgnoreCase);

        var unownedHeroOffers = GameDataLoader.Tokens
            .Where(t => !unlockedSet.Contains(t.Id))
            .Select(t => new MarketHeroOfferDto(
                SkuId: $"hero_{t.Id}",
                TokenId: t.Id,
                HeroId: t.HeroId ?? t.Id,
                HeroName: t.HeroName ?? t.Name,
                HeroTitle: t.HeroTitle ?? t.PowerName,
                TokenName: t.Name,
                PowerName: t.PowerName,
                PowerDesc: t.PowerDesc,
                HeroAssetKey: t.HeroAssetKey ?? $"hero_{t.HeroId ?? t.Id}",
                RealMoneyOnly: true,
                PriceIrr: MarketCatalog.HeroPriceIrr,
                PriceUsd: MarketCatalog.HeroPriceUsd
            ))
            .ToList();

        var ownedCosmeticIds = await db.PlayerOwnedCosmetics
            .AsNoTracking()
            .Where(c => c.UserId == userId)
            .Select(c => c.CosmeticId)
            .ToListAsync(ct);

        var ownedCosmeticSet = new HashSet<string>(TreasuryCatalog.DefaultOwnedIds, StringComparer.Ordinal);
        foreach (var id in ownedCosmeticIds)
        {
            ownedCosmeticSet.Add(id);
        }

        var dailyOffers = MarketCatalog.GetDailyCosmetics(now)
            .Select(o => new MarketDailyCosmeticDto(
                CosmeticId: o.CosmeticId,
                NameFa: o.NameFa,
                Category: o.Category,
                CategoryFa: o.CategoryFa,
                Rarity: o.Rarity,
                DescriptionFa: o.DescriptionFa,
                PreviewKey: o.PreviewKey,
                BadgeColor: o.BadgeColor,
                Currency: o.Currency,
                Price: o.Price,
                Owned: ownedCosmeticSet.Contains(o.CosmeticId)
            ))
            .ToList();

        var gemPacks = MarketCatalog.GemPacks
            .Select(p => new MarketGemPackDto(
                SkuId: p.SkuId,
                TitleFa: p.TitleFa,
                SubtitleFa: p.SubtitleFa,
                GemAmount: p.GemAmount,
                BonusPercent: p.BonusPercent,
                RealMoneyOnly: true,
                PriceIrr: p.PriceIrr,
                PriceUsd: p.PriceUsd
            ))
            .ToList();

        var activeSeason = await seasonService.EnsureActiveSeasonAsync(ct);
        var ownsRoyalPass = await db.PlayerSeasonProgress
            .AsNoTracking()
            .AnyAsync(p => p.UserId == userId && p.SeasonId == activeSeason.Id && p.RoyalPassUnlocked, ct);

        var royalPass = new MarketRoyalPassDto(
            SkuId: MarketCatalog.RoyalPass.SkuId,
            TitleFa: MarketCatalog.RoyalPass.TitleFa,
            SubtitleFa: MarketCatalog.RoyalPass.SubtitleFa,
            RealMoneyOnly: true,
            PriceIrr: MarketCatalog.RoyalPass.PriceIrr,
            PriceUsd: MarketCatalog.RoyalPass.PriceUsd,
            Owned: ownsRoyalPass
        );

        var isGuest = string.Equals(user.AuthType, "guest", StringComparison.OrdinalIgnoreCase);

        return new MarketOverviewDto(
            ServerNowUtc: now,
            DailyRotationDate: now.ToString("yyyy-MM-dd"),
            SecondsUntilDailyReset: secondsUntilReset,
            IsGuest: isGuest,
            AccountLinkRequiredForIap: isGuest,
            SupportedProviders: PaymentProviders.All,
            OwnedHeroIds: unlockedHeroes,
            Heroes: unownedHeroOffers,
            DailyCosmetics: dailyOffers,
            GemPacks: gemPacks,
            RoyalPass: royalPass
        );
    }

    public async Task<MarketActionResult<MarketPurchaseResponse>> PurchaseDailyCosmeticAsync(
        string userId,
        MarketPurchaseRequest request,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.ItemId))
        {
            return Fail<MarketPurchaseResponse>(MarketActionError.InvalidInput, "invalid_item_id", "شناسهٔ قلم خرید نامعتبر است.");
        }

        if (MarketCatalog.IsHeroIdentifier(request.ItemId))
        {
            return Fail<MarketPurchaseResponse>(
                MarketActionError.HeroRealMoneyOnly,
                "hero_real_money_only",
                "آزادسازی ۶ پهلوان غیرآغازین منحصراً با خرید مستقیم با پول واقعی انجام می‌شود و با زرِ خزانه یا گوهرِ فَرّه امکان‌پذیر نیست.");
        }

        var userExists = await db.Users.AsNoTracking().AnyAsync(u => u.Id == userId, ct);
        if (!userExists)
        {
            return Fail<MarketPurchaseResponse>(MarketActionError.UserNotFound, "user_not_found", "کاربر یافت نشد.");
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var dailyOffers = MarketCatalog.GetDailyCosmetics(now);
        var offer = dailyOffers.FirstOrDefault(o => string.Equals(o.CosmeticId, request.ItemId.Trim(), StringComparison.Ordinal));
        if (offer is null)
        {
            return Fail<MarketPurchaseResponse>(
                MarketActionError.NotFound,
                "item_not_in_daily_rotation",
                "این قلم تزئینی در ویترین روزانهٔ امروز چارسو موجود نیست.");
        }

        var idempotencyKey = string.IsNullOrWhiteSpace(request.IdempotencyKey)
            ? $"chaharsoo_daily:{userId}:{now:yyyy-MM-dd}:{offer.CosmeticId}"
            : request.IdempotencyKey.Trim();

        var isReplay = await db.WalletTransactions
            .AsNoTracking()
            .AnyAsync(t => t.IdempotencyKey == idempotencyKey && t.UserId == userId, ct);

        if (!isReplay)
        {
            var alreadyOwned = TreasuryCatalog.DefaultOwnedIds.Contains(offer.CosmeticId) ||
                await db.PlayerOwnedCosmetics.AsNoTracking()
                    .AnyAsync(c => c.UserId == userId && c.CosmeticId == offer.CosmeticId, ct);

            if (alreadyOwned)
            {
                return Fail<MarketPurchaseResponse>(
                    MarketActionError.Conflict,
                    "cosmetic_already_owned",
                    "این قلم تزئینی پیش‌تر در گنجینهٔ شما آزاد شده است.");
            }
        }

        var debit = await walletLedger.DebitAsync(
            userId,
            offer.Currency,
            offer.Price,
            idempotencyKey,
            "chaharsoo_daily_purchase",
            offer.CosmeticId,
            ct);

        if (debit.Error != WalletMutationError.None)
        {
            return debit.Error switch
            {
                WalletMutationError.InsufficientBalance => Fail<MarketPurchaseResponse>(
                    MarketActionError.InsufficientBalance, "insufficient_balance", debit.ErrorMessage ?? "موجودی کافی نیست."),
                WalletMutationError.IdempotencyConflict or WalletMutationError.ConcurrencyConflict => Fail<MarketPurchaseResponse>(
                    MarketActionError.Conflict, "idempotency_conflict", debit.ErrorMessage ?? "تداخل در کلید یکتا."),
                WalletMutationError.UserNotFound => Fail<MarketPurchaseResponse>(
                    MarketActionError.UserNotFound, "user_not_found", debit.ErrorMessage ?? "کاربر یافت نشد."),
                _ => Fail<MarketPurchaseResponse>(
                    MarketActionError.InvalidInput, "invalid_input", debit.ErrorMessage ?? "درخواست خرید نامعتبر است.")
            };
        }

        var grant = await treasuryService.GrantCosmeticAsync(userId, offer.CosmeticId, "chaharsoo_daily", ct);
        if (!grant.Success)
        {
            return Fail<MarketPurchaseResponse>(
                MarketActionError.InvalidInput,
                grant.ErrorCode ?? "grant_failed",
                grant.ErrorMessage ?? "خطا در افزودن قلم تزئینی به گنجینه.");
        }

        return new MarketActionResult<MarketPurchaseResponse>(
            MarketActionError.None,
            null,
            null,
            new MarketPurchaseResponse(
                WasDuplicate: debit.WasDuplicate,
                CosmeticId: offer.CosmeticId,
                Currency: offer.Currency,
                Price: offer.Price,
                Wallet: debit.Wallet!));
    }

    public async Task<MarketActionResult<IapInitiateResponse>> InitiateIapAsync(
        string userId,
        IapInitiateRequest request,
        CancellationToken ct = default)
    {
        var user = await db.Users
            .AsNoTracking()
            .Include(u => u.Profile)
            .FirstOrDefaultAsync(u => u.Id == userId, ct);

        if (user is null || user.Profile is null)
        {
            return Fail<IapInitiateResponse>(MarketActionError.UserNotFound, "user_not_found", "کاربر یافت نشد.");
        }

        if (string.Equals(user.AuthType, "guest", StringComparison.OrdinalIgnoreCase))
        {
            return Fail<IapInitiateResponse>(
                MarketActionError.AccountLinkRequired,
                "account_link_required",
                "برای خرید با پول واقعی، ابتدا اکانت مهمان خود را به شماره موبایل (OTP) یا Google/Apple متصل کنید.");
        }

        var provider = PaymentProviders.Normalize(request.Provider);
        if (provider is null)
        {
            return Fail<IapInitiateResponse>(
                MarketActionError.InvalidInput,
                "invalid_provider",
                "درگاه پرداخت انتخاب‌شده پشتیبانی نمی‌شود.");
        }

        var currency = PaymentCurrencies.Normalize(request.Currency);
        if (currency is null)
        {
            return Fail<IapInitiateResponse>(
                MarketActionError.InvalidInput,
                "invalid_currency",
                "ارز پرداخت باید IRR یا USD باشد.");
        }

        var sku = MarketCatalog.FindRealMoneySku(request.SkuId);
        if (sku is null)
        {
            return Fail<IapInitiateResponse>(
                MarketActionError.NotFound,
                "sku_not_found",
                "کد محصول در چارسویِ کاروان یافت نشد.");
        }

        if (sku.SkuType == MarketSkuTypes.HeroUnlock && sku.TokenId is not null)
        {
            var unlocked = ParseStringList(user.Profile.UnlockedHeroesJson);
            if (unlocked.Contains(sku.TokenId, StringComparer.OrdinalIgnoreCase))
            {
                return Fail<IapInitiateResponse>(
                    MarketActionError.Conflict,
                    "hero_already_owned",
                    "این پهلوان پیش‌تر برای اکانت شما آزاد شده است.");
            }
        }
        else if (sku.SkuType == MarketSkuTypes.RoyalPass)
        {
            var ownsPass = await db.PaymentReceipts.AsNoTracking()
                .AnyAsync(r => r.UserId == userId && r.SkuId == sku.SkuId && r.Status == "verified", ct);
            if (ownsPass)
            {
                return Fail<IapInitiateResponse>(
                    MarketActionError.Conflict,
                    "royal_pass_already_owned",
                    "پیمانِ شاهیِ این فصل پیش‌تر برای شما فعال شده است.");
            }
        }

        var amount = currency == PaymentCurrencies.Irr ? (decimal)sku.PriceIrr : sku.PriceUsd;
        var gatewayResp = await paymentGateway.InitiateAsync(
            new PaymentGatewayInitiateRequest(userId, provider, sku.SkuId, currency, amount, sku.TitleFa),
            ct);

        if (!gatewayResp.Success || string.IsNullOrWhiteSpace(gatewayResp.CheckoutToken))
        {
            return Fail<IapInitiateResponse>(
                MarketActionError.PaymentVerificationFailed,
                gatewayResp.ErrorCode ?? "gateway_initiate_failed",
                gatewayResp.ErrorMessage ?? "اتصال به درگاه پرداخت با خطا مواجه شد.");
        }

        return new MarketActionResult<IapInitiateResponse>(
            MarketActionError.None,
            null,
            null,
            new IapInitiateResponse(
                SkuId: sku.SkuId,
                SkuType: sku.SkuType,
                Provider: provider,
                Currency: currency,
                Amount: amount,
                CheckoutToken: gatewayResp.CheckoutToken,
                CheckoutUrl: gatewayResp.CheckoutUrl ?? string.Empty));
    }

    public async Task<MarketActionResult<IapVerifyResponse>> VerifyIapAsync(
        string userId,
        IapVerifyRequest request,
        CancellationToken ct = default)
    {
        var user = await db.Users
            .Include(u => u.Profile)
            .FirstOrDefaultAsync(u => u.Id == userId, ct);

        if (user is null || user.Profile is null)
        {
            return Fail<IapVerifyResponse>(MarketActionError.UserNotFound, "user_not_found", "کاربر یافت نشد.");
        }

        if (string.Equals(user.AuthType, "guest", StringComparison.OrdinalIgnoreCase))
        {
            return Fail<IapVerifyResponse>(
                MarketActionError.AccountLinkRequired,
                "account_link_required",
                "برای خرید با پول واقعی، ابتدا اکانت مهمان خود را به شماره موبایل (OTP) یا Google/Apple متصل کنید.");
        }

        var externalReceiptId = request.ExternalReceiptId?.Trim();
        if (string.IsNullOrWhiteSpace(externalReceiptId) || externalReceiptId.Length > 128)
        {
            return Fail<IapVerifyResponse>(MarketActionError.InvalidInput, "invalid_receipt_id", "شناسهٔ رسید پرداخت نامعتبر است.");
        }

        var provider = PaymentProviders.Normalize(request.Provider);
        if (provider is null)
        {
            return Fail<IapVerifyResponse>(MarketActionError.InvalidInput, "invalid_provider", "درگاه پرداخت نامعتبر است.");
        }

        var currency = PaymentCurrencies.Normalize(request.Currency);
        if (currency is null)
        {
            return Fail<IapVerifyResponse>(MarketActionError.InvalidInput, "invalid_currency", "ارز پرداخت باید IRR یا USD باشد.");
        }

        var sku = MarketCatalog.FindRealMoneySku(request.SkuId);
        if (sku is null)
        {
            return Fail<IapVerifyResponse>(MarketActionError.NotFound, "sku_not_found", "کد محصول یافت نشد.");
        }

        // Idempotent replay check before calling external payment gateway
        var existingReceipt = await db.PaymentReceipts
            .AsNoTracking()
            .FirstOrDefaultAsync(r => r.ExternalReceiptId == externalReceiptId, ct);

        if (existingReceipt is not null)
        {
            return await BuildReplayResponseAsync(existingReceipt, userId, ct);
        }

        var expectedAmount = currency == PaymentCurrencies.Irr ? (decimal)sku.PriceIrr : sku.PriceUsd;
        var verification = await paymentGateway.VerifyReceiptAsync(
            new PaymentGatewayVerifyRequest(
                userId,
                provider,
                sku.SkuId,
                externalReceiptId,
                request.ReceiptToken ?? string.Empty,
                currency,
                expectedAmount),
            ct);

        if (!verification.Verified)
        {
            return Fail<IapVerifyResponse>(
                MarketActionError.PaymentVerificationFailed,
                verification.ErrorCode ?? "payment_verification_failed",
                verification.ErrorMessage ?? "تأیید رسید پرداخت در درگاه ناموفق بود.");
        }

        var verifiedSku = MarketCatalog.FindRealMoneySku(verification.VerifiedSkuId ?? sku.SkuId) ?? sku;
        var now = timeProvider.GetUtcNow().UtcDateTime;

        string? unlockedHeroId = null;
        var grantedGems = 0;
        var royalPassUnlocked = false;

        if (verifiedSku.SkuType == MarketSkuTypes.HeroUnlock && verifiedSku.TokenId is not null)
        {
            var unlockedList = ParseStringList(user.Profile.UnlockedHeroesJson);
            if (!unlockedList.Contains(verifiedSku.TokenId, StringComparer.OrdinalIgnoreCase))
            {
                unlockedList.Add(verifiedSku.TokenId);
                user.Profile.UnlockedHeroesJson = JsonSerializer.Serialize(unlockedList);
                user.Profile.UpdatedAtUtc = now;
            }
            unlockedHeroId = verifiedSku.TokenId;
        }
        else if (verifiedSku.SkuType == MarketSkuTypes.GemPack)
        {
            grantedGems = verifiedSku.GemAmount;
        }
        else if (verifiedSku.SkuType == MarketSkuTypes.RoyalPass)
        {
            royalPassUnlocked = true;
        }

        var receiptEntity = new PaymentReceiptEntity
        {
            ExternalReceiptId = externalReceiptId,
            UserId = userId,
            Provider = verification.Provider ?? provider,
            SkuId = verifiedSku.SkuId,
            SkuType = verifiedSku.SkuType,
            Currency = verification.Currency ?? currency,
            Amount = verification.Amount > 0 ? verification.Amount : expectedAmount,
            Status = "verified",
            FulfillmentJson = JsonSerializer.Serialize(new
            {
                unlockedHeroId,
                grantedGems,
                royalPassUnlocked
            }),
            VerifiedAtUtc = now
        };

        db.PaymentReceipts.Add(receiptEntity);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            db.ChangeTracker.Clear();
            var raced = await db.PaymentReceipts
                .AsNoTracking()
                .FirstOrDefaultAsync(r => r.ExternalReceiptId == externalReceiptId, ct);
            if (raced is not null)
            {
                return await BuildReplayResponseAsync(raced, userId, ct);
            }
            throw;
        }

        if (royalPassUnlocked)
        {
            await seasonService.UnlockRoyalPassFromIapAsync(userId, externalReceiptId, ct);
        }

        WalletSnapshotDto? wallet;
        if (grantedGems > 0)
        {
            var credit = await walletLedger.CreditAsync(
                userId,
                WalletCurrencies.FarrahGems,
                grantedGems,
                $"iap:{externalReceiptId}",
                "chaharsoo_iap_gem_pack",
                externalReceiptId,
                ct);
            wallet = credit.Wallet;
        }
        else
        {
            wallet = await walletLedger.GetWalletAsync(userId, ct);
        }

        return new MarketActionResult<IapVerifyResponse>(
            MarketActionError.None,
            null,
            null,
            new IapVerifyResponse(
                WasDuplicate: false,
                ExternalReceiptId: receiptEntity.ExternalReceiptId,
                SkuId: receiptEntity.SkuId,
                SkuType: receiptEntity.SkuType,
                Provider: receiptEntity.Provider,
                Currency: receiptEntity.Currency,
                Amount: receiptEntity.Amount,
                UnlockedHeroId: unlockedHeroId,
                GrantedGems: grantedGems,
                RoyalPassUnlocked: royalPassUnlocked,
                Wallet: wallet));
    }

    private async Task<MarketActionResult<IapVerifyResponse>> BuildReplayResponseAsync(
        PaymentReceiptEntity existingReceipt,
        string userId,
        CancellationToken ct)
    {
        if (!string.Equals(existingReceipt.UserId, userId, StringComparison.Ordinal))
        {
            return Fail<IapVerifyResponse>(
                MarketActionError.Conflict,
                "receipt_already_claimed",
                "این رسید پرداخت پیش‌تر برای اکانت دیگری ثبت شده است.");
        }

        var existingSku = MarketCatalog.FindRealMoneySku(existingReceipt.SkuId);
        var wallet = await walletLedger.GetWalletAsync(userId, ct);

        return new MarketActionResult<IapVerifyResponse>(
            MarketActionError.None,
            null,
            null,
            new IapVerifyResponse(
                WasDuplicate: true,
                ExternalReceiptId: existingReceipt.ExternalReceiptId,
                SkuId: existingReceipt.SkuId,
                SkuType: existingReceipt.SkuType,
                Provider: existingReceipt.Provider,
                Currency: existingReceipt.Currency,
                Amount: existingReceipt.Amount,
                UnlockedHeroId: existingSku?.TokenId,
                GrantedGems: existingSku?.GemAmount ?? 0,
                RoyalPassUnlocked: existingReceipt.SkuType == MarketSkuTypes.RoyalPass,
                Wallet: wallet));
    }

    private static MarketActionResult<T> Fail<T>(MarketActionError error, string code, string message) =>
        new(error, code, message, default);

    private static List<string> ParseStringList(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        try
        {
            return JsonSerializer.Deserialize<List<string>>(json) ?? [];
        }
        catch
        {
            return [];
        }
    }
}
