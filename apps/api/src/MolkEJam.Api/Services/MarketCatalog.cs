using MolkEJam.Api.Localization;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;

public static class MarketSkuTypes
{
    public const string HeroUnlock = "hero_unlock";
    public const string GemPack = "gem_pack";
    public const string RoyalPass = "royal_pass";
}

public sealed record RealMoneySkuDefinition(
    string SkuId,
    string SkuType,
    string TitleFa,
    string SubtitleFa,
    long PriceIrr,
    decimal PriceUsd,
    string? TokenId = null,
    int GemAmount = 0,
    int BonusPercent = 0
);

public sealed record DailyCosmeticOfferDefinition(
    string CosmeticId,
    string NameFa,
    string Category,
    string CategoryFa,
    string Rarity,
    string DescriptionFa,
    string PreviewKey,
    string BadgeColor,
    string Currency,
    int Price
);

public static class MarketCatalog
{
    public const int DailyOfferCount = 4;
    public const long HeroPriceIrr = 490_000L;
    public const decimal HeroPriceUsd = 1.99m;

    public static readonly IReadOnlyList<RealMoneySkuDefinition> GemPacks =
    [
        new("gems_100", MarketSkuTypes.GemPack, ApiText.Get("catalog.market.gems_100.title"), ApiText.Get("catalog.market.gems_100.subtitle"), 190_000L, 0.99m, GemAmount: 100, BonusPercent: 0),
        new("gems_350", MarketSkuTypes.GemPack, ApiText.Get("catalog.market.gems_350.title"), ApiText.Get("catalog.market.gems_350.subtitle"), 590_000L, 2.99m, GemAmount: 350, BonusPercent: 15),
        new("gems_800", MarketSkuTypes.GemPack, ApiText.Get("catalog.market.gems_800.title"), ApiText.Get("catalog.market.gems_800.subtitle"), 1_190_000L, 5.99m, GemAmount: 800, BonusPercent: 25),
        new("gems_1800", MarketSkuTypes.GemPack, ApiText.Get("catalog.market.gems_1800.title"), ApiText.Get("catalog.market.gems_1800.subtitle"), 2_390_000L, 11.99m, GemAmount: 1800, BonusPercent: 40)
    ];

    public static readonly RealMoneySkuDefinition RoyalPass = new(
        SkuId: "royal_pass_s1",
        SkuType: MarketSkuTypes.RoyalPass,
        TitleFa: ApiText.Get("catalog.market.royal_pass_s1.title"),
        SubtitleFa: ApiText.Get("catalog.market.royal_pass_s1.subtitle"),
        PriceIrr: 990_000L,
        PriceUsd: 4.99m
    );

    public static readonly IReadOnlyList<RealMoneySkuDefinition> HeroSkus =
        GameDataLoader.Tokens.Select(t => new RealMoneySkuDefinition(
            SkuId: $"hero_{t.Id}",
            SkuType: MarketSkuTypes.HeroUnlock,
            TitleFa: t.HeroName ?? t.Name,
            SubtitleFa: t.HeroTitle ?? t.PowerName,
            PriceIrr: HeroPriceIrr,
            PriceUsd: HeroPriceUsd,
            TokenId: t.Id
        )).ToList();

    private static readonly IReadOnlyDictionary<string, RealMoneySkuDefinition> RealMoneyBySkuId =
        HeroSkus
            .Concat(GemPacks)
            .Append(RoyalPass)
            .ToDictionary(s => s.SkuId, StringComparer.OrdinalIgnoreCase);

    private static readonly IReadOnlyList<TreasuryItemDefinition> GoldEligibleCosmetics =
        TreasuryCatalog.All
            .Where(i => !i.IsDefault && (i.Rarity is "common" or "rare"))
            .ToList();

    private static readonly IReadOnlyList<TreasuryItemDefinition> GemEligibleCosmetics =
        TreasuryCatalog.All
            .Where(i => !i.IsDefault && (i.Rarity is "epic" or "legendary"))
            .ToList();

    public static RealMoneySkuDefinition? FindRealMoneySku(string? skuId)
    {
        if (string.IsNullOrWhiteSpace(skuId)) return null;
        var trimmed = skuId.Trim();
        if (string.Equals(trimmed, "royal_pass_current", StringComparison.OrdinalIgnoreCase))
            return RoyalPass;
        return RealMoneyBySkuId.TryGetValue(trimmed, out var sku) ? sku : null;
    }

    public static bool IsHeroIdentifier(string? id)
    {
        if (string.IsNullOrWhiteSpace(id)) return false;
        var trimmed = id.Trim();
        if (trimmed.StartsWith("hero_", StringComparison.OrdinalIgnoreCase))
        {
            var tokenPart = trimmed["hero_".Length..];
            return GameDataLoader.Tokens.Any(t => string.Equals(t.Id, tokenPart, StringComparison.OrdinalIgnoreCase));
        }

        return GameDataLoader.Tokens.Any(t =>
            string.Equals(t.Id, trimmed, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(t.HeroId, trimmed, StringComparison.OrdinalIgnoreCase));
    }

    public static IReadOnlyList<DailyCosmeticOfferDefinition> GetDailyCosmetics(DateTime utcNow)
    {
        var dayIndex = (long)Math.Floor((utcNow - DateTime.UnixEpoch).TotalDays);
        if (dayIndex < 0) dayIndex = 0;

        var offers = new List<DailyCosmeticOfferDefinition>(DailyOfferCount);
        var picked = new HashSet<string>(StringComparer.Ordinal);

        // Pick 2 treasury_gold offers (common/rare) and 2 farrah_gems offers (epic/legendary)
        PickFromPool(GoldEligibleCosmetics, dayIndex, stride: 2, count: 2, picked, offers);
        PickFromPool(GemEligibleCosmetics, dayIndex, stride: 2, count: 2, picked, offers);

        return offers;
    }

    private static void PickFromPool(
        IReadOnlyList<TreasuryItemDefinition> pool,
        long dayIndex,
        int stride,
        int count,
        HashSet<string> picked,
        List<DailyCosmeticOfferDefinition> output)
    {
        if (pool.Count == 0) return;

        var start = (int)((dayIndex * stride) % pool.Count);
        var added = 0;
        for (var offset = 0; offset < pool.Count && added < count; offset++)
        {
            var item = pool[(start + offset) % pool.Count];
            if (!picked.Add(item.Id)) continue;

            var (currency, price) = GetCosmeticPrice(item.Rarity);
            output.Add(new DailyCosmeticOfferDefinition(
                CosmeticId: item.Id,
                NameFa: item.NameFa,
                Category: item.Category,
                CategoryFa: item.CategoryFa,
                Rarity: item.Rarity,
                DescriptionFa: item.DescriptionFa,
                PreviewKey: item.PreviewKey,
                BadgeColor: item.BadgeColor,
                Currency: currency,
                Price: price
            ));
            added++;
        }
    }

    private static (string Currency, int Price) GetCosmeticPrice(string rarity) =>
        rarity switch
        {
            "common" => (WalletCurrencies.TreasuryGold, 450),
            "rare" => (WalletCurrencies.TreasuryGold, 900),
            "epic" => (WalletCurrencies.FarrahGems, 120),
            "legendary" => (WalletCurrencies.FarrahGems, 240),
            _ => (WalletCurrencies.TreasuryGold, 500)
        };
}
