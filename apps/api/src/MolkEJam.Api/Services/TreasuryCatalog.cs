using MolkEJam.Api.Localization;

namespace MolkEJam.Api.Services;

public static class TreasuryCategories
{
    public const string BoardTheme = "board_theme";
    public const string DiceSkin = "dice_skin";
    public const string AvatarFrame = "avatar_frame";
    public const string HeroSkin = "hero_skin";
    public const string RelicCrest = "relic_crest";
    public const string RajazPack = "rajaz_pack";
}

public static class TreasuryDefaults
{
    public const string ThemeId = "theme_lapis";
    public const string DiceId = "dice_default_ivory";
    public const string FrameId = "frame_default_gold";
    public const int MaxPinnedRelics = 6;
}

public sealed record TreasuryItemDefinition(
    string Id,
    string NameFa,
    string Category,
    string CategoryFa,
    string Rarity,
    string DescriptionFa,
    string PreviewKey,
    string BadgeColor,
    bool IsDefault = false,
    string? ThemeVariant = null
);

public static class TreasuryCatalog
{
    public const int TotalCatalogSize = 80;

    private static TreasuryItemDefinition Item(
        string id, string category, string categoryKey, string rarity,
        string previewKey, string badgeColor, bool isDefault = false, string? themeVariant = null) =>
        new(
            id,
            ApiText.Get($"catalog.treasury.items.{id}.name"),
            category,
            ApiText.Get($"catalog.treasury.categories.{categoryKey}"),
            rarity,
            ApiText.Get($"catalog.treasury.items.{id}.description"),
            previewKey,
            badgeColor,
            isDefault,
            themeVariant);

    public static readonly IReadOnlyList<TreasuryItemDefinition> All =
    [
        // ================= 1. BOARD THEMES (8) — Strictly Personal UI Environment =================
        Item("theme_lapis", TreasuryCategories.BoardTheme, nameof(TreasuryCategories.BoardTheme), "common", "tile_39_persepolis", "#1be4d4", isDefault: true, themeVariant: "lapis"),
        Item("theme_atash", TreasuryCategories.BoardTheme, nameof(TreasuryCategories.BoardTheme), "rare", "tile_37_damavand", "#ff5638", themeVariant: "atash"),
        Item("theme_persepolis_dawn", TreasuryCategories.BoardTheme, nameof(TreasuryCategories.BoardTheme), "epic", "tile_39_persepolis", "#f59e0b", themeVariant: "lapis"),
        Item("theme_kiani_crown_gold", TreasuryCategories.BoardTheme, nameof(TreasuryCategories.BoardTheme), "legendary", "tile_39_persepolis", "#facc15", themeVariant: "atash"),
        Item("theme_alborz_mist", TreasuryCategories.BoardTheme, nameof(TreasuryCategories.BoardTheme), "rare", "tile_37_damavand", "#38bdf8", themeVariant: "lapis"),
        Item("theme_mazandaran_jade", TreasuryCategories.BoardTheme, nameof(TreasuryCategories.BoardTheme), "epic", "tile_16_mazandaran", "#10b981", themeVariant: "lapis"),
        Item("theme_zabol_amber", TreasuryCategories.BoardTheme, nameof(TreasuryCategories.BoardTheme), "rare", "tile_37_damavand", "#f97316", themeVariant: "atash"),
        Item("theme_nowruz_garden", TreasuryCategories.BoardTheme, nameof(TreasuryCategories.BoardTheme), "legendary", "tile_39_persepolis", "#ec4899", themeVariant: "lapis"),

        // ================= 2. 3D DICE SKINS (16) — Visible to All Opponents =================
        Item("dice_default_ivory", TreasuryCategories.DiceSkin, nameof(TreasuryCategories.DiceSkin), "common", "token_jam", "#e2e8f0", isDefault: true),
        Item("dice_lapis_filigree", TreasuryCategories.DiceSkin, nameof(TreasuryCategories.DiceSkin), "common", "token_jam", "#38bdf8"),
        Item("dice_saffron_caravan", TreasuryCategories.DiceSkin, nameof(TreasuryCategories.DiceSkin), "common", "token_rakhsh", "#f59e0b"),
        Item("dice_simurgh_feather", TreasuryCategories.DiceSkin, nameof(TreasuryCategories.DiceSkin), "rare", "token_simurgh", "#2dd4bf"),
        Item("dice_jam_e_jam", TreasuryCategories.DiceSkin, nameof(TreasuryCategories.DiceSkin), "legendary", "token_jam", "#facc15"),
        Item("dice_atash_ember", TreasuryCategories.DiceSkin, nameof(TreasuryCategories.DiceSkin), "rare", "token_siavash", "#ef4444"),
        Item("dice_turquoise_nishapur", TreasuryCategories.DiceSkin, nameof(TreasuryCategories.DiceSkin), "rare", "token_bazuband", "#06b6d4"),
        Item("dice_obsidian_div", TreasuryCategories.DiceSkin, nameof(TreasuryCategories.DiceSkin), "epic", "token_gorz", "#94a3b8"),
        Item("dice_bronze_zabol", TreasuryCategories.DiceSkin, nameof(TreasuryCategories.DiceSkin), "common", "token_gorz", "#d97706"),
        Item("dice_pearl_siraf", TreasuryCategories.DiceSkin, nameof(TreasuryCategories.DiceSkin), "rare", "token_jam", "#f1f5f9"),
        Item("dice_emerald_bactria", TreasuryCategories.DiceSkin, nameof(TreasuryCategories.DiceSkin), "epic", "token_arash", "#10b981"),
        Item("dice_ruby_damavand", TreasuryCategories.DiceSkin, nameof(TreasuryCategories.DiceSkin), "epic", "token_derafsh", "#f43f5e"),
        Item("dice_jade_oxus", TreasuryCategories.DiceSkin, nameof(TreasuryCategories.DiceSkin), "common", "token_rakhsh", "#34d399"),
        Item("dice_silver_moon", TreasuryCategories.DiceSkin, nameof(TreasuryCategories.DiceSkin), "rare", "token_bazuband", "#cbd5e1"),
        Item("dice_royal_enamel", TreasuryCategories.DiceSkin, nameof(TreasuryCategories.DiceSkin), "epic", "token_derafsh", "#60a5fa"),
        Item("dice_farrah_celestial", TreasuryCategories.DiceSkin, nameof(TreasuryCategories.DiceSkin), "legendary", "token_simurgh", "#a855f7"),

        // ================= 3. AVATAR FRAMES (16) — Visible to All Opponents =================
        Item("frame_default_gold", TreasuryCategories.AvatarFrame, nameof(TreasuryCategories.AvatarFrame), "common", "hero_rostam", "#f4c85b", isDefault: true),
        Item("frame_bronze_toranj", TreasuryCategories.AvatarFrame, nameof(TreasuryCategories.AvatarFrame), "common", "hero_rostam", "#d97706"),
        Item("frame_silver_shamseh", TreasuryCategories.AvatarFrame, nameof(TreasuryCategories.AvatarFrame), "rare", "hero_kaykhosrow", "#94a3b8"),
        Item("frame_derafsh_kavian", TreasuryCategories.AvatarFrame, nameof(TreasuryCategories.AvatarFrame), "epic", "hero_gordafarid", "#f43f5e"),
        Item("frame_lapis_arch", TreasuryCategories.AvatarFrame, nameof(TreasuryCategories.AvatarFrame), "common", "hero_rostam", "#38bdf8"),
        Item("frame_fire_ring", TreasuryCategories.AvatarFrame, nameof(TreasuryCategories.AvatarFrame), "epic", "hero_gordafarid", "#ff5638"),
        Item("frame_simurgh_wings", TreasuryCategories.AvatarFrame, nameof(TreasuryCategories.AvatarFrame), "legendary", "hero_kaykhosrow", "#1be4d4"),
        Item("frame_kiani_crown", TreasuryCategories.AvatarFrame, nameof(TreasuryCategories.AvatarFrame), "legendary", "hero_kaykhosrow", "#facc15"),
        Item("frame_alborz_stone", TreasuryCategories.AvatarFrame, nameof(TreasuryCategories.AvatarFrame), "common", "hero_arash", "#94a3b8"),
        Item("frame_arash_arrows", TreasuryCategories.AvatarFrame, nameof(TreasuryCategories.AvatarFrame), "rare", "hero_arash", "#f59e0b"),
        Item("frame_mazandaran_vines", TreasuryCategories.AvatarFrame, nameof(TreasuryCategories.AvatarFrame), "rare", "hero_rostam", "#10b981"),
        Item("frame_pearl_crescent", TreasuryCategories.AvatarFrame, nameof(TreasuryCategories.AvatarFrame), "rare", "hero_gordafarid", "#e2e8f0"),
        Item("frame_ruby_bastion", TreasuryCategories.AvatarFrame, nameof(TreasuryCategories.AvatarFrame), "epic", "hero_gordafarid", "#e11d48"),
        Item("frame_turquoise_tile", TreasuryCategories.AvatarFrame, nameof(TreasuryCategories.AvatarFrame), "common", "hero_arash", "#06b6d4"),
        Item("frame_amber_sun", TreasuryCategories.AvatarFrame, nameof(TreasuryCategories.AvatarFrame), "epic", "hero_rostam", "#fb923c"),
        Item("frame_celestial_astrolabe", TreasuryCategories.AvatarFrame, nameof(TreasuryCategories.AvatarFrame), "legendary", "hero_kaykhosrow", "#c084fc"),

        // ================= 4. HERO SKINS (16) — Purely Cosmetic Portraits/Motifs =================
        Item("skin_rostam_babr_bayan", TreasuryCategories.HeroSkin, nameof(TreasuryCategories.HeroSkin), "legendary", "hero_rostam", "#facc15"),
        Item("skin_rostam_haft_khan", TreasuryCategories.HeroSkin, nameof(TreasuryCategories.HeroSkin), "epic", "hero_rostam", "#f97316"),
        Item("skin_gordafarid_crimson", TreasuryCategories.HeroSkin, nameof(TreasuryCategories.HeroSkin), "epic", "hero_gordafarid", "#ef4444"),
        Item("skin_gordafarid_moon", TreasuryCategories.HeroSkin, nameof(TreasuryCategories.HeroSkin), "rare", "hero_gordafarid", "#38bdf8"),
        Item("skin_kaykhosrow_jam", TreasuryCategories.HeroSkin, nameof(TreasuryCategories.HeroSkin), "legendary", "hero_kaykhosrow", "#1be4d4"),
        Item("skin_kaykhosrow_nowruz", TreasuryCategories.HeroSkin, nameof(TreasuryCategories.HeroSkin), "epic", "hero_kaykhosrow", "#a855f7"),
        Item("skin_arash_alborz", TreasuryCategories.HeroSkin, nameof(TreasuryCategories.HeroSkin), "legendary", "hero_arash", "#f59e0b"),
        Item("skin_arash_emerald", TreasuryCategories.HeroSkin, nameof(TreasuryCategories.HeroSkin), "rare", "hero_arash", "#10b981"),
        Item("skin_tahmineh_samangan", TreasuryCategories.HeroSkin, nameof(TreasuryCategories.HeroSkin), "epic", "hero_gordafarid", "#ec4899"),
        Item("skin_siavash_fire", TreasuryCategories.HeroSkin, nameof(TreasuryCategories.HeroSkin), "legendary", "hero_rostam", "#ff5638"),
        Item("skin_kaveh_anvil", TreasuryCategories.HeroSkin, nameof(TreasuryCategories.HeroSkin), "epic", "hero_rostam", "#d97706"),
        Item("skin_zal_simurgh", TreasuryCategories.HeroSkin, nameof(TreasuryCategories.HeroSkin), "epic", "hero_kaykhosrow", "#e2e8f0"),
        Item("skin_esfandiar_bronze", TreasuryCategories.HeroSkin, nameof(TreasuryCategories.HeroSkin), "rare", "hero_arash", "#f59e0b"),
        Item("skin_sohrab_dawn", TreasuryCategories.HeroSkin, nameof(TreasuryCategories.HeroSkin), "rare", "hero_arash", "#38bdf8"),
        Item("skin_bijan_guardian", TreasuryCategories.HeroSkin, nameof(TreasuryCategories.HeroSkin), "common", "hero_rostam", "#60a5fa"),
        Item("skin_faridun_oxhead", TreasuryCategories.HeroSkin, nameof(TreasuryCategories.HeroSkin), "legendary", "hero_kaykhosrow", "#facc15"),

        // ================= 5. RELIC CRESTS (16) — Displayable in 6-Slot Profile Showcase =================
        Item("crest_rakhsh_hoof", TreasuryCategories.RelicCrest, nameof(TreasuryCategories.RelicCrest), "common", "token_rakhsh", "#f59e0b"),
        Item("crest_gorz_gaosar", TreasuryCategories.RelicCrest, nameof(TreasuryCategories.RelicCrest), "rare", "token_gorz", "#d97706"),
        Item("crest_simurgh_seal", TreasuryCategories.RelicCrest, nameof(TreasuryCategories.RelicCrest), "epic", "token_simurgh", "#1be4d4"),
        Item("crest_jam_e_jam", TreasuryCategories.RelicCrest, nameof(TreasuryCategories.RelicCrest), "legendary", "token_jam", "#facc15"),
        Item("crest_arash_bow", TreasuryCategories.RelicCrest, nameof(TreasuryCategories.RelicCrest), "epic", "token_arash", "#38bdf8"),
        Item("crest_derafsh_kavian", TreasuryCategories.RelicCrest, nameof(TreasuryCategories.RelicCrest), "legendary", "token_derafsh", "#f43f5e"),
        Item("crest_kiani_crown", TreasuryCategories.RelicCrest, nameof(TreasuryCategories.RelicCrest), "legendary", "token_jam", "#fde047"),
        Item("crest_bazuband_tahmineh", TreasuryCategories.RelicCrest, nameof(TreasuryCategories.RelicCrest), "rare", "token_bazuband", "#ec4899"),
        Item("crest_siavash_flame", TreasuryCategories.RelicCrest, nameof(TreasuryCategories.RelicCrest), "epic", "token_siavash", "#ff5638"),
        Item("crest_siraf_compass", TreasuryCategories.RelicCrest, nameof(TreasuryCategories.RelicCrest), "common", "token_jam", "#06b6d4"),
        Item("crest_balkh_scroll", TreasuryCategories.RelicCrest, nameof(TreasuryCategories.RelicCrest), "common", "token_rakhsh", "#cbd5e1"),
        Item("crest_anahita_chalice", TreasuryCategories.RelicCrest, nameof(TreasuryCategories.RelicCrest), "rare", "token_simurgh", "#38bdf8"),
        Item("crest_mehr_sunstone", TreasuryCategories.RelicCrest, nameof(TreasuryCategories.RelicCrest), "rare", "token_gorz", "#fb923c"),
        Item("crest_damavand_peak", TreasuryCategories.RelicCrest, nameof(TreasuryCategories.RelicCrest), "epic", "token_arash", "#94a3b8"),
        Item("crest_persepolis_lion", TreasuryCategories.RelicCrest, nameof(TreasuryCategories.RelicCrest), "legendary", "token_derafsh", "#f59e0b"),
        Item("crest_nowruz_coin", TreasuryCategories.RelicCrest, nameof(TreasuryCategories.RelicCrest), "common", "token_jam", "#f4c85b"),
        Item("event_damavand_crest", TreasuryCategories.RelicCrest, nameof(TreasuryCategories.RelicCrest), "legendary", "tile_37_damavand", "#facc15"),

        // ================= 6. RAJAZ PACKS (8) — Shahnameh Battle Verse Packs =================
        Item("rajaz_pack_classic", TreasuryCategories.RajazPack, nameof(TreasuryCategories.RajazPack), "common", "token_gorz", "#f4c85b", isDefault: true),
        Item("rajaz_pack_rostam", TreasuryCategories.RajazPack, nameof(TreasuryCategories.RajazPack), "rare", "hero_rostam", "#f97316"),
        Item("rajaz_pack_gordafarid", TreasuryCategories.RajazPack, nameof(TreasuryCategories.RajazPack), "rare", "hero_gordafarid", "#f43f5e"),
        Item("rajaz_pack_kaykhosrow", TreasuryCategories.RajazPack, nameof(TreasuryCategories.RajazPack), "epic", "hero_kaykhosrow", "#1be4d4"),
        Item("rajaz_pack_arash", TreasuryCategories.RajazPack, nameof(TreasuryCategories.RajazPack), "epic", "hero_arash", "#38bdf8"),
        Item("rajaz_pack_kaveh", TreasuryCategories.RajazPack, nameof(TreasuryCategories.RajazPack), "epic", "token_derafsh", "#ef4444"),
        Item("rajaz_pack_simurgh", TreasuryCategories.RajazPack, nameof(TreasuryCategories.RajazPack), "legendary", "token_simurgh", "#a855f7"),
        Item("rajaz_pack_nowruz", TreasuryCategories.RajazPack, nameof(TreasuryCategories.RajazPack), "rare", "token_jam", "#10b981")
    ];

    public static readonly IReadOnlyDictionary<string, TreasuryItemDefinition> ById =
        All.ToDictionary(i => i.Id, StringComparer.Ordinal);

    public static readonly IReadOnlySet<string> DefaultOwnedIds =
        All.Where(i => i.IsDefault).Select(i => i.Id).ToHashSet(StringComparer.Ordinal);

    public static TreasuryItemDefinition? Find(string? id) =>
        !string.IsNullOrWhiteSpace(id) && ById.TryGetValue(id.Trim(), out var def) ? def : null;
}
