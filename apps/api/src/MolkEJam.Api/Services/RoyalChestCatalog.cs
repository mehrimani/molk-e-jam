using MolkEJam.Api.Localization;

namespace MolkEJam.Api.Services;

public static class RoyalChestCatalog
{
    public const int MaxFreeCharges = 2;
    public const int FreeRechargeHours = 6;
    public const int MaxVictorySlots = 4;

    public static readonly ChestTierSpec Free = new("free", ApiText.Get("chests.tiers.free"), TimeSpan.FromHours(FreeRechargeHours), 60);
    public static readonly ChestTierSpec Bronze = new("bronze", ApiText.Get("chests.tiers.bronze"), TimeSpan.FromHours(3), 120);
    public static readonly ChestTierSpec Silver = new("silver", ApiText.Get("chests.tiers.silver"), TimeSpan.FromHours(6), 240);
    public static readonly ChestTierSpec Gold = new("gold", ApiText.Get("chests.tiers.gold"), TimeSpan.FromHours(12), 480);
    public static readonly ChestTierSpec Kiani = new("kiani", ApiText.Get("chests.tiers.kiani"), TimeSpan.FromHours(24), 900);

    public static readonly ChestTierSpec[] VictoryCycle =
    [
        Bronze, Silver, Bronze, Gold, Bronze, Silver, Bronze, Kiani
    ];

    public static ChestTierSpec GetTierSpec(string tier) => tier switch
    {
        "free" => Free,
        "bronze" => Bronze,
        "silver" => Silver,
        "gold" => Gold,
        "kiani" => Kiani,
        _ => Bronze
    };

    public static int ComputeSpeedupGemCost(TimeSpan remaining)
    {
        if (remaining <= TimeSpan.Zero) return 0;
        return Math.Max(1, (int)Math.Ceiling(remaining.TotalHours * 5.0));
    }

    public static readonly CosmeticCatalogItem[] FreeAndBronzePool =
    [
        new("dice_lapis_filigree", ApiText.Get("chests.fallback_cosmetics.dice_lapis_filigree"), "dice_skin", "common", 75),
        new("frame_bronze_toranj", ApiText.Get("chests.fallback_cosmetics.frame_bronze_toranj"), "avatar_frame", "common", 75),
        new("crest_rakhsh_hoof", ApiText.Get("chests.fallback_cosmetics.crest_rakhsh_hoof"), "relic_crest", "common", 75),
        new("dice_saffron_caravan", ApiText.Get("chests.fallback_cosmetics.dice_saffron_caravan"), "dice_skin", "common", 75)
    ];

    public static readonly CosmeticCatalogItem[] SilverAndGoldPool =
    [
        new("frame_silver_shamseh", ApiText.Get("chests.fallback_cosmetics.frame_silver_shamseh"), "avatar_frame", "rare", 150),
        new("dice_simurgh_feather", ApiText.Get("chests.fallback_cosmetics.dice_simurgh_feather"), "dice_skin", "rare", 150),
        new("theme_persepolis_dawn", ApiText.Get("chests.fallback_cosmetics.theme_persepolis_dawn"), "board_theme", "epic", 300),
        new("crest_gorz_gaosar", ApiText.Get("chests.fallback_cosmetics.crest_gorz_gaosar"), "relic_crest", "rare", 150)
    ];

    public static readonly CosmeticCatalogItem[] KianiPool =
    [
        new("theme_kiani_crown_gold", ApiText.Get("chests.fallback_cosmetics.theme_kiani_crown_gold"), "board_theme", "legendary", 600),
        new("dice_jam_e_jam", ApiText.Get("chests.fallback_cosmetics.dice_jam_e_jam"), "dice_skin", "legendary", 600),
        new("frame_derafsh_kavian", ApiText.Get("chests.fallback_cosmetics.frame_derafsh_kavian"), "avatar_frame", "epic", 300)
    ];

    public static CosmeticCatalogItem[] GetPoolForTier(string tier) => tier switch
    {
        "free" or "bronze" => FreeAndBronzePool,
        "silver" or "gold" => SilverAndGoldPool,
        "kiani" => KianiPool,
        _ => FreeAndBronzePool
    };
}
