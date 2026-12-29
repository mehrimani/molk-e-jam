using System.Globalization;
using System.Text.Json;
using MolkEJam.Api.Localization;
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
