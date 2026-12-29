using System.Globalization;
using System.Text.Json;
using MolkEJam.Api.Localization;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;


public sealed partial class MarketService
{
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
            return Fail<IapInitiateResponse>(MarketActionError.UserNotFound, "user_not_found", ApiText.Get("market.user_not_found"));
        }

        if (string.Equals(user.AuthType, "guest", StringComparison.OrdinalIgnoreCase))
        {
            return Fail<IapInitiateResponse>(
                MarketActionError.AccountLinkRequired,
                "account_link_required",
                ApiText.Get("market.account_link_required"));
        }

        var provider = PaymentProviders.Normalize(request.Provider);
        if (provider is null)
        {
            return Fail<IapInitiateResponse>(
                MarketActionError.InvalidInput,
                "invalid_provider",
                ApiText.Get("market.unsupported_provider"));
        }

        var currency = PaymentCurrencies.Normalize(request.Currency);
        if (currency is null)
        {
            return Fail<IapInitiateResponse>(
                MarketActionError.InvalidInput,
                "invalid_currency",
                ApiText.Get("market.invalid_currency"));
        }

        var sku = MarketCatalog.FindRealMoneySku(request.SkuId);
        if (sku is null)
        {
            return Fail<IapInitiateResponse>(
                MarketActionError.NotFound,
                "sku_not_found",
                ApiText.Get("market.sku_not_found"));
        }

        if (sku.SkuType == MarketSkuTypes.HeroUnlock && sku.TokenId is not null)
        {
            var unlocked = JsonStringListHelper.Deserialize(user.Profile.UnlockedHeroesJson);
            if (unlocked.Contains(sku.TokenId, StringComparer.OrdinalIgnoreCase))
            {
                return Fail<IapInitiateResponse>(
                    MarketActionError.Conflict,
                    "hero_already_owned",
                    ApiText.Get("market.hero_already_owned"));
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
                    ApiText.Get("market.royal_pass_already_active"));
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
                gatewayResp.ErrorMessage ?? ApiText.Get("market.gateway_error"));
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
            return Fail<IapVerifyResponse>(MarketActionError.UserNotFound, "user_not_found", ApiText.Get("market.user_not_found"));
        }

        if (string.Equals(user.AuthType, "guest", StringComparison.OrdinalIgnoreCase))
        {
            return Fail<IapVerifyResponse>(
                MarketActionError.AccountLinkRequired,
                "account_link_required",
                ApiText.Get("market.account_link_required"));
        }

        var externalReceiptId = request.ExternalReceiptId?.Trim();
        if (string.IsNullOrWhiteSpace(externalReceiptId) || externalReceiptId.Length > 128)
        {
            return Fail<IapVerifyResponse>(MarketActionError.InvalidInput, "invalid_receipt_id", ApiText.Get("market.invalid_receipt_id"));
        }

        var provider = PaymentProviders.Normalize(request.Provider);
        if (provider is null)
        {
            return Fail<IapVerifyResponse>(MarketActionError.InvalidInput, "invalid_provider", ApiText.Get("market.invalid_provider"));
        }

        var currency = PaymentCurrencies.Normalize(request.Currency);
        if (currency is null)
        {
            return Fail<IapVerifyResponse>(MarketActionError.InvalidInput, "invalid_currency", ApiText.Get("market.invalid_currency"));
        }

        var sku = MarketCatalog.FindRealMoneySku(request.SkuId);
        if (sku is null)
        {
            return Fail<IapVerifyResponse>(MarketActionError.NotFound, "sku_not_found", ApiText.Get("market.sku_not_found_short"));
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
                verification.ErrorMessage ?? ApiText.Get("market.receipt_verify_failed"));
        }

        var verifiedSku = MarketCatalog.FindRealMoneySku(verification.VerifiedSkuId ?? sku.SkuId) ?? sku;
        var now = timeProvider.GetUtcNow().UtcDateTime;

        string? unlockedHeroId = null;
        var grantedGems = 0;
        var royalPassUnlocked = false;

        if (verifiedSku.SkuType == MarketSkuTypes.HeroUnlock && verifiedSku.TokenId is not null)
        {
            var unlockedList = JsonStringListHelper.Deserialize(user.Profile.UnlockedHeroesJson);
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
                ApiText.Get("market.receipt_used_by_other"));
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

}
