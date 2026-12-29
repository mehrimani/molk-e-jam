using System.Globalization;
using System.Text.Json;
using MolkEJam.Api.Localization;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;


public sealed partial class MarketService(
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

        var unlockedHeroes = JsonStringListHelper.Deserialize(user.Profile.UnlockedHeroesJson)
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
            DailyRotationDate: now.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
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
            return Fail<MarketPurchaseResponse>(MarketActionError.InvalidInput, "invalid_item_id", ApiText.Get("market.invalid_item_id"));
        }

        if (MarketCatalog.IsHeroIdentifier(request.ItemId))
        {
            return Fail<MarketPurchaseResponse>(
                MarketActionError.HeroRealMoneyOnly,
                "hero_real_money_only",
                ApiText.Get("market.hero_real_money_only"));
        }

        var userExists = await db.Users.AsNoTracking().AnyAsync(u => u.Id == userId, ct);
        if (!userExists)
        {
            return Fail<MarketPurchaseResponse>(MarketActionError.UserNotFound, "user_not_found", ApiText.Get("market.user_not_found"));
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var dailyOffers = MarketCatalog.GetDailyCosmetics(now);
        var offer = dailyOffers.FirstOrDefault(o => string.Equals(o.CosmeticId, request.ItemId.Trim(), StringComparison.Ordinal));
        if (offer is null)
        {
            return Fail<MarketPurchaseResponse>(
                MarketActionError.NotFound,
                "item_not_in_daily_rotation",
                ApiText.Get("market.not_in_daily_showcase"));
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
                    ApiText.Get("market.already_owned_cosmetic"));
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
                    MarketActionError.InsufficientBalance, "insufficient_balance", debit.ErrorMessage ?? ApiText.Get("market.insufficient_balance")),
                WalletMutationError.IdempotencyConflict or WalletMutationError.ConcurrencyConflict => Fail<MarketPurchaseResponse>(
                    MarketActionError.Conflict, "idempotency_conflict", debit.ErrorMessage ?? ApiText.Get("market.idempotency_conflict")),
                WalletMutationError.UserNotFound => Fail<MarketPurchaseResponse>(
                    MarketActionError.UserNotFound, "user_not_found", debit.ErrorMessage ?? ApiText.Get("market.user_not_found")),
                _ => Fail<MarketPurchaseResponse>(
                    MarketActionError.InvalidInput, "invalid_input", debit.ErrorMessage ?? ApiText.Get("market.invalid_purchase"))
            };
        }

        var grant = await treasuryService.GrantCosmeticAsync(userId, offer.CosmeticId, "chaharsoo_daily", ct);
        if (!grant.Success)
        {
            return Fail<MarketPurchaseResponse>(
                MarketActionError.InvalidInput,
                grant.ErrorCode ?? "grant_failed",
                grant.ErrorMessage ?? ApiText.Get("market.cosmetic_grant_failed"));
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


    private static MarketActionResult<T> Fail<T>(MarketActionError error, string code, string message) =>
        new(error, code, message, default);

}
