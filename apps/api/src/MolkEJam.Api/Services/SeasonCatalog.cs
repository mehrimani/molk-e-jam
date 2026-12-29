using MolkEJam.Api.Localization;

namespace MolkEJam.Api.Services;

public static class SeasonRewardTypes
{
    public const string TreasuryGold = "treasury_gold";
    public const string FarrahGems = "farrah_gems";
    public const string Cosmetic = "cosmetic";
}

public static class SeasonTracks
{
    public const string Free = "free";
    public const string Royal = "royal";

    public static string? Normalize(string? track)
    {
        if (string.IsNullOrWhiteSpace(track)) return null;
        return track.Trim().ToLowerInvariant() switch
        {
            Free => Free,
            Royal => Royal,
            _ => null
        };
    }
}

public sealed record SeasonRewardDef(
    string Type,
    int Amount,
    string? CosmeticId,
    string LabelFa
);

public sealed record SeasonTierDef(
    int Tier,
    int RequiredXp,
    SeasonRewardDef FreeReward,
    SeasonRewardDef RoyalReward
);

public sealed record SeasonMetadataDef(
    string Id,
    int SeasonNumber,
    string TitleFa,
    string SubtitleFa,
    string BannerAssetKey
);

public sealed record SeasonEndTierReward(
    string LeagueTierId,
    string LeagueTierNameFa,
    int TreasuryGold,
    int FarrahGems
);

public static class SeasonCatalog
{
    public const int DurationDays = 60;
    public const int TotalTiers = 50;
    public const int XpPerTier = 1000;
    public const int MaxSeasonXp = TotalTiers * XpPerTier;
    public const int RoyalPassGemCost = 500;
    public const int DefaultSeasonNumber = 7;

    private static readonly Dictionary<int, string> RoyalCosmeticByTier = new()
    {
        [2] = "dice_simurgh_feather",
        [5] = "frame_bronze_toranj",
        [10] = "crest_simurgh_seal",
        [15] = "theme_alborz_mist",
        [20] = "dice_turquoise_nishapur",
        [25] = "frame_silver_shamseh",
        [30] = "skin_zal_simurgh",
        [35] = "rajaz_pack_simurgh",
        [40] = "dice_farrah_celestial",
        [45] = "frame_simurgh_wings",
        [50] = "theme_kiani_crown_gold"
    };

    private static readonly Dictionary<int, string> FreeCosmeticByTier = new()
    {
        [10] = "crest_nowruz_coin",
        [25] = "dice_lapis_filigree",
        [40] = "frame_lapis_arch",
        [50] = "crest_kiani_crown"
    };

    public static readonly IReadOnlyList<SeasonTierDef> Tiers = BuildTiers();

    private static IReadOnlyList<SeasonTierDef> BuildTiers()
    {
        var list = new List<SeasonTierDef>(TotalTiers);
        for (var tier = 1; tier <= TotalTiers; tier++)
        {
            var requiredXp = tier * XpPerTier;

            SeasonRewardDef freeReward;
            if (FreeCosmeticByTier.TryGetValue(tier, out var freeCosmeticId))
            {
                var item = TreasuryCatalog.Find(freeCosmeticId);
                freeReward = new SeasonRewardDef(
                    SeasonRewardTypes.Cosmetic,
                    1,
                    freeCosmeticId,
                    item?.NameFa ?? freeCosmeticId);
            }
            else if (tier % 5 == 0)
            {
                var gems = 10 + (tier / 5) * 5;
                freeReward = new SeasonRewardDef(
                    SeasonRewardTypes.FarrahGems,
                    gems,
                    null,
                    ApiText.Format("catalog.season.gems_reward", gems));
            }
            else
            {
                var gold = 150 + (tier - 1) * 15;
                freeReward = new SeasonRewardDef(
                    SeasonRewardTypes.TreasuryGold,
                    gold,
                    null,
                    ApiText.Format("catalog.season.gold_reward", gold));
            }

            SeasonRewardDef royalReward;
            if (RoyalCosmeticByTier.TryGetValue(tier, out var royalCosmeticId))
            {
                var item = TreasuryCatalog.Find(royalCosmeticId);
                royalReward = new SeasonRewardDef(
                    SeasonRewardTypes.Cosmetic,
                    1,
                    royalCosmeticId,
                    item?.NameFa ?? royalCosmeticId);
            }
            else if (tier % 3 == 0)
            {
                var gems = 20 + (tier / 3) * 5;
                royalReward = new SeasonRewardDef(
                    SeasonRewardTypes.FarrahGems,
                    gems,
                    null,
                    ApiText.Format("catalog.season.gems_reward", gems));
            }
            else
            {
                var gold = 300 + (tier - 1) * 25;
                royalReward = new SeasonRewardDef(
                    SeasonRewardTypes.TreasuryGold,
                    gold,
                    null,
                    ApiText.Format("catalog.season.gold_reward", gold));
            }

            list.Add(new SeasonTierDef(tier, requiredXp, freeReward, royalReward));
        }

        return list;
    }

    public static SeasonMetadataDef GetSeasonMetadata(int seasonNumber) => seasonNumber switch
    {
        7 => new("season-7-simurgh", 7, ApiText.Get("catalog.season.s7.title"), ApiText.Get("catalog.season.s7.subtitle"), "tile_27_simurgh"),
        8 => new("season-8-damavand", 8, ApiText.Get("catalog.season.s8.title"), ApiText.Get("catalog.season.s8.subtitle"), "tile_37_damavand"),
        9 => new("season-9-nowruz", 9, ApiText.Get("catalog.season.s9.title"), ApiText.Get("catalog.season.s9.subtitle"), "tile_39_persepolis"),
        10 => new("season-10-mazandaran", 10, ApiText.Get("catalog.season.s10.title"), ApiText.Get("catalog.season.s10.subtitle"), "tile_16_mazandaran"),
        _ => new($"season-{seasonNumber}-kiani", seasonNumber, ApiText.Format("catalog.season.default_title", seasonNumber), ApiText.Get("catalog.season.default_subtitle"), "tile_27_simurgh")
    };

    public static SeasonEndTierReward GetSeasonEndReward(int peakMmr)
    {
        var tier = LeagueTierCalculator.Compute(peakMmr);
        return tier.TierId switch
        {
            "sarbaz_3" => new(tier.TierId, tier.TierNameFa, 200, 5),
            "sarbaz_2" => new(tier.TierId, tier.TierNameFa, 300, 10),
            "marzban_3" => new(tier.TierId, tier.TierNameFa, 450, 15),
            "marzban_2" => new(tier.TierId, tier.TierNameFa, 600, 25),
            "marzban_1" => new(tier.TierId, tier.TierNameFa, 800, 40),
            "pahlavan" => new(tier.TierId, tier.TierNameFa, 1200, 65),
            "sepahbod" => new(tier.TierId, tier.TierNameFa, 1800, 100),
            "jahan_pahlavan" => new(tier.TierId, tier.TierNameFa, 2500, 150),
            _ => new(tier.TierId, tier.TierNameFa, 450, 15)
        };
    }

    public static int ComputeSoftResetMmr(int oldMmr) =>
        (int)Math.Round(0.7 * oldMmr + 0.3 * 2500);
}
