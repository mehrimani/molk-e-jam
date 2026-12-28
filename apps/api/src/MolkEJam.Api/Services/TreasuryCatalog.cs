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

    public static readonly IReadOnlyList<TreasuryItemDefinition> All =
    [
        // ================= 1. BOARD THEMES (8) — Strictly Personal UI Environment =================
        new("theme_lapis", "تالار لاجورد و فیروزه", TreasuryCategories.BoardTheme, "تم تالار", "common",
            "نورپردازی تذهیب لاجوردی و فیروزه‌ای شاهنشاهی (تم پایه)", "tile_39_persepolis", "#1be4d4", IsDefault: true, ThemeVariant: "lapis"),
        new("theme_atash", "آتشکدهٔ فَرّه و عقیق", TreasuryCategories.BoardTheme, "تم تالار", "rare",
            "تالار سرخ و زرینِ آذرگشسب با شعلهٔ فَرّهٔ ایزدی", "tile_37_damavand", "#ff5638", ThemeVariant: "atash"),
        new("theme_persepolis_dawn", "تمِ سپیده‌دمِ تختِ جمشید", TreasuryCategories.BoardTheme, "تم تالار", "epic",
            "پرتو طلایی بامداد بر ستون‌های پارسه", "tile_39_persepolis", "#f59e0b", ThemeVariant: "lapis"),
        new("theme_kiani_crown_gold", "تمِ تاجِ کیانیِ زرین", TreasuryCategories.BoardTheme, "تم تالار", "legendary",
            "تالار زراندودِ بارگاه کیخسرو با تذهیب شاهانه", "tile_39_persepolis", "#facc15", ThemeVariant: "atash"),
        new("theme_alborz_mist", "مهِ سپیدِ البرزکوه", TreasuryCategories.BoardTheme, "تم تالار", "rare",
            "پس‌زمینهٔ خنکِ قله‌های سیمرغ و سپهر نیلگون", "tile_37_damavand", "#38bdf8", ThemeVariant: "lapis"),
        new("theme_mazandaran_jade", "بیشهٔ زمردینِ مازندران", TreasuryCategories.BoardTheme, "تم تالار", "epic",
            "تذهیب جنگل‌های مه‌آلود و رازآلود مازندران", "tile_16_mazandaran", "#10b981", ThemeVariant: "lapis"),
        new("theme_zabol_amber", "کهربایِ زابلستان", TreasuryCategories.BoardTheme, "تم تالار", "rare",
            "گرمای آفتاب سیستان و زادگاه رستمِ دستان", "tile_37_damavand", "#f97316", ThemeVariant: "atash"),
        new("theme_nowruz_garden", "باغِ درگاهِ نوروز", TreasuryCategories.BoardTheme, "تم تالار", "legendary",
            "شکوفه‌های بهاری و تذهیب فیروزه و ارغوان", "tile_39_persepolis", "#ec4899", ThemeVariant: "lapis"),

        // ================= 2. 3D DICE SKINS (16) — Visible to All Opponents =================
        new("dice_default_ivory", "تاسِ عاجِ کیانی", TreasuryCategories.DiceSkin, "تاس سه‌بعدی", "common",
            "تاس سه‌بعدی عاج و طلای کلاسیک (پیش‌فرض)", "token_jam", "#e2e8f0", IsDefault: true),
        new("dice_lapis_filigree", "تاسِ لاجوردِ تذهیب", TreasuryCategories.DiceSkin, "تاس سه‌بعدی", "common",
            "تاس سنگ لاجورد با خال‌های زرین", "token_jam", "#38bdf8"),
        new("dice_saffron_caravan", "تاسِ زعفرانیِ کاروان", TreasuryCategories.DiceSkin, "تاس سه‌بعدی", "common",
            "تاس کهربایی الهام‌گرفته از کاروانسراهای راه شاهی", "token_rakhsh", "#f59e0b"),
        new("dice_simurgh_feather", "تاسِ پَرِ سیمرغ", TreasuryCategories.DiceSkin, "تاس سه‌بعدی", "rare",
            "تاس فیروزه‌ای با درخشش پرهای افسانه‌ای سیمرغ", "token_simurgh", "#2dd4bf"),
        new("dice_jam_e_jam", "تاسِ جامِ جَم", TreasuryCategories.DiceSkin, "تاس سه‌بعدی", "legendary",
            "تاس بلورین با هالهٔ جهان‌نمای جامِ جَم", "token_jam", "#facc15"),
        new("dice_atash_ember", "تاسِ اخگرِ آذرگشسب", TreasuryCategories.DiceSkin, "تاس سه‌بعدی", "rare",
            "تاس عقیق سرخ با رگه‌های آتشین", "token_siavash", "#ef4444"),
        new("dice_turquoise_nishapur", "تاسِ فیروزهٔ نیشابور", TreasuryCategories.DiceSkin, "تاس سه‌بعدی", "rare",
            "سنگ فیروزهٔ اصل با مرصع‌کاری نقره", "token_bazuband", "#06b6d4"),
        new("dice_obsidian_div", "تاسِ سنگِ سیاهِ دیو", TreasuryCategories.DiceSkin, "تاس سه‌بعدی", "epic",
            "تاس آبسیدینِ غار دیو سپید با نقش‌های نقره‌ای", "token_gorz", "#94a3b8"),
        new("dice_bronze_zabol", "تاسِ مفرغِ زابل", TreasuryCategories.DiceSkin, "تاس سه‌بعدی", "common",
            "تاس برنزی حکاکی‌شده با نقش سپر پهلوانی", "token_gorz", "#d97706"),
        new("dice_pearl_siraf", "تاسِ مرواریدِ سیراف", TreasuryCategories.DiceSkin, "تاس سه‌بعدی", "rare",
            "تاس صدفیِ بندرگاه سیراف با جلای دریایی", "token_jam", "#f1f5f9"),
        new("dice_emerald_bactria", "تاسِ زمردِ بلخ", TreasuryCategories.DiceSkin, "تاس سه‌بعدی", "epic",
            "تاس زمردین با خطوط گره‌چینی طلایی", "token_arash", "#10b981"),
        new("dice_ruby_damavand", "تاسِ یاقوتِ دماوند", TreasuryCategories.DiceSkin, "تاس سه‌بعدی", "epic",
            "تاس یاقوتِ سرخ با درخشش کوهستان", "token_derafsh", "#f43f5e"),
        new("dice_jade_oxus", "تاسِ یشمِ جیحون", TreasuryCategories.DiceSkin, "تاس سه‌بعدی", "common",
            "تاس یشم سبز با حاشیهٔ برنجی", "token_rakhsh", "#34d399"),
        new("dice_silver_moon", "تاسِ مهتابِ تیسفون", TreasuryCategories.DiceSkin, "تاس سه‌بعدی", "rare",
            "تاس نقره‌فام با طرح هلال و شمسه", "token_bazuband", "#cbd5e1"),
        new("dice_royal_enamel", "تاسِ میناکاریِ شاهی", TreasuryCategories.DiceSkin, "تاس سه‌بعدی", "epic",
            "میناکاری لاجورد و طلای اصفهان", "token_derafsh", "#60a5fa"),
        new("dice_farrah_celestial", "تاسِ سپهرِ کیانی", TreasuryCategories.DiceSkin, "تاس سه‌بعدی", "legendary",
            "تاس کهکشانی با خطوط طلایی دوازده سپهر", "token_simurgh", "#a855f7"),

        // ================= 3. AVATAR FRAMES (16) — Visible to All Opponents =================
        new("frame_default_gold", "قابِ زرینِ پایه", TreasuryCategories.AvatarFrame, "قاب تذهیب", "common",
            "حاشیهٔ زرین کلاسیک پهلوانان (پیش‌فرض)", "hero_rostam", "#f4c85b", IsDefault: true),
        new("frame_bronze_toranj", "قابِ ترنجِ برنزی", TreasuryCategories.AvatarFrame, "قاب تذهیب", "common",
            "قاب مفرغی با نقش ترنج اصیل ایرانی", "hero_rostam", "#d97706"),
        new("frame_silver_shamseh", "قابِ شمسهٔ سیمین", TreasuryCategories.AvatarFrame, "قاب تذهیب", "rare",
            "شمسهٔ دوازده‌پر با جلای نقره و فیروزه", "hero_kaykhosrow", "#94a3b8"),
        new("frame_derafsh_kavian", "قابِ درفشِ کاویانی", TreasuryCategories.AvatarFrame, "قاب تذهیب", "epic",
            "قاب مرصع با نشانِ سرخ و زرین درفش کاویانی", "hero_gordafarid", "#f43f5e"),
        new("frame_lapis_arch", "قابِ طاقِ لاجورد", TreasuryCategories.AvatarFrame, "قاب تذهیب", "common",
            "قوس جناغی با کاشی‌کاری لاجوردی", "hero_rostam", "#38bdf8"),
        new("frame_fire_ring", "قابِ حلقهٔ آتشِ سیاوش", TreasuryCategories.AvatarFrame, "قاب تذهیب", "epic",
            "شعله‌های زرین و سرخِ آزمون آتش", "hero_gordafarid", "#ff5638"),
        new("frame_simurgh_wings", "قابِ بالِ سیمرغ", TreasuryCategories.AvatarFrame, "قاب تذهیب", "legendary",
            "دو بال درخشان سیمرغ در پیرامون پرترهٔ پهلوان", "hero_kaykhosrow", "#1be4d4"),
        new("frame_kiani_crown", "قابِ افسرِ کیانی", TreasuryCategories.AvatarFrame, "قاب تذهیب", "legendary",
            "تاجِ زرین شاهان کیانی با نگین‌های فیروزه", "hero_kaykhosrow", "#facc15"),
        new("frame_alborz_stone", "قابِ صخرهٔ البرز", TreasuryCategories.AvatarFrame, "قاب تذهیب", "common",
            "حاشیهٔ سنگی حکاکی‌شده به سبک تخت جمشید", "hero_arash", "#94a3b8"),
        new("frame_arash_arrows", "قابِ تیرهایِ آرش", TreasuryCategories.AvatarFrame, "قاب تذهیب", "rare",
            "کمان و تیرهای زرین در چهار گوشهٔ قاب", "hero_arash", "#f59e0b"),
        new("frame_mazandaran_vines", "قابِ پیچکِ مازندران", TreasuryCategories.AvatarFrame, "قاب تذهیب", "rare",
            "اسلیمی‌های زمردین با گل‌های تذهیب", "hero_rostam", "#10b981"),
        new("frame_pearl_crescent", "قابِ هلالِ مروارید", TreasuryCategories.AvatarFrame, "قاب تذهیب", "rare",
            "نگین‌های مروارید بر زمینهٔ نیلی", "hero_gordafarid", "#e2e8f0"),
        new("frame_ruby_bastion", "قابِ بارویِ دژِ سپید", TreasuryCategories.AvatarFrame, "قاب تذهیب", "epic",
            "کنگره‌های دژ شاهی با نگین یاقوت", "hero_gordafarid", "#e11d48"),
        new("frame_turquoise_tile", "قابِ کاشیِ هفت‌رنگ", TreasuryCategories.AvatarFrame, "قاب تذهیب", "common",
            "نقش کاشی‌کاری هفت‌رنگ سنتی", "hero_arash", "#06b6d4"),
        new("frame_amber_sun", "قابِ خورشیدِ مِهر", TreasuryCategories.AvatarFrame, "قاب تذهیب", "epic",
            "پرتوهای زرین آذرگاه مهر", "hero_rostam", "#fb923c"),
        new("frame_celestial_astrolabe", "قابِ اسطرلابِ سپهر", TreasuryCategories.AvatarFrame, "قاب تذهیب", "legendary",
            "حلقه‌های برنجی اسطرلاب نجومی شاهنامه", "hero_kaykhosrow", "#c084fc"),

        // ================= 4. HERO SKINS (16) — Purely Cosmetic Portraits/Motifs =================
        new("skin_rostam_babr_bayan", "رستمِ ببرِ بیانِ زرین", TreasuryCategories.HeroSkin, "پوسته پهلوان", "legendary",
            "نگارهٔ تذهیب‌شدهٔ رستم با جوشن ببر بیان", "hero_rostam", "#facc15"),
        new("skin_rostam_haft_khan", "رستمِ فاتحِ هفت‌خوان", TreasuryCategories.HeroSkin, "پوسته پهلوان", "epic",
            "رستم با درفش پیروزی بر دیو سپید", "hero_rostam", "#f97316"),
        new("skin_gordafarid_crimson", "گردآفریدِ دژِ سپید", TreasuryCategories.HeroSkin, "پوسته پهلوان", "epic",
            "زره سرخ و زرینِ بانوی رزمنده", "hero_gordafarid", "#ef4444"),
        new("skin_gordafarid_moon", "گردآفریدِ سپیده‌دم", TreasuryCategories.HeroSkin, "پوسته پهلوان", "rare",
            "پوشش نقره‌فام نگهبان مرز ایران", "hero_gordafarid", "#38bdf8"),
        new("skin_kaykhosrow_jam", "کیخسروِ نگهبانِ جام", TreasuryCategories.HeroSkin, "پوسته پهلوان", "legendary",
            "تاج و ردای لاجوردی شاه جهان‌بین", "hero_kaykhosrow", "#1be4d4"),
        new("skin_kaykhosrow_nowruz", "کیخسروِ جشنِ نوروز", TreasuryCategories.HeroSkin, "پوسته پهلوان", "epic",
            "ردای بهاری با نقش شمسهٔ زرین", "hero_kaykhosrow", "#a855f7"),
        new("skin_arash_alborz", "آرشِ قلهٔ دماوند", TreasuryCategories.HeroSkin, "پوسته پهلوان", "legendary",
            "کمانگیر افسانه‌ای در روشنایی تیر مرزآفرین", "hero_arash", "#f59e0b"),
        new("skin_arash_emerald", "آرشِ بیشه‌زار", TreasuryCategories.HeroSkin, "پوسته پهلوان", "rare",
            "پوشش شکارچیان البرز با تذهیب سبز", "hero_arash", "#10b981"),
        new("skin_tahmineh_samangan", "تهمینهٔ سمنگان", TreasuryCategories.HeroSkin, "پوسته پهلوان", "epic",
            "نگارهٔ بانوی سمنگان با بازوبند گوهرنشان", "hero_gordafarid", "#ec4899"),
        new("skin_siavash_fire", "سیاوشِ گذر از آتش", TreasuryCategories.HeroSkin, "پوسته پهلوان", "legendary",
            "سوار بر شبرنگِ بهزاد میان شعله‌های پاک", "hero_rostam", "#ff5638"),
        new("skin_kaveh_anvil", "کاوهٔ آهنگرِ بیدار", TreasuryCategories.HeroSkin, "پوسته پهلوان", "epic",
            "کاوه با پیش‌بند چرمی و درفش کاویانی", "hero_rostam", "#d97706"),
        new("skin_zal_simurgh", "زالِ زر و سیمرغ", TreasuryCategories.HeroSkin, "پوسته پهلوان", "epic",
            "زال سپیدموی با پر درخشان سیمرغ", "hero_kaykhosrow", "#e2e8f0"),
        new("skin_esfandiar_bronze", "اسفندیارِ رویین‌تن", TreasuryCategories.HeroSkin, "پوسته پهلوان", "rare",
            "زره مفرغی شکست‌ناپذیر", "hero_arash", "#f59e0b"),
        new("skin_sohrab_dawn", "سهرابِ سپیده‌دم", TreasuryCategories.HeroSkin, "پوسته پهلوان", "rare",
            "پهلوان جوان با نیزهٔ زرین", "hero_arash", "#38bdf8"),
        new("skin_bijan_guardian", "بیژنِ پهلوانِ مرز", TreasuryCategories.HeroSkin, "پوسته پهلوان", "common",
            "پوشش جنگی پهلوانان ایران‌زمین", "hero_rostam", "#60a5fa"),
        new("skin_faridun_oxhead", "فریدونِ گرزِ گاوسار", TreasuryCategories.HeroSkin, "پوسته پهلوان", "legendary",
            "فریدون با گرز گاوسار در تالار جمشید", "hero_kaykhosrow", "#facc15"),

        // ================= 5. RELIC CRESTS (16) — Displayable in 6-Slot Profile Showcase =================
        new("crest_rakhsh_hoof", "نشانِ سُمِ رخش", TreasuryCategories.RelicCrest, "یادگار", "common",
            "نعل زرین رخشِ وفادار، یادگار دشت‌های زابل", "token_rakhsh", "#f59e0b"),
        new("crest_gorz_gaosar", "نشانِ گرزِ گاوسار", TreasuryCategories.RelicCrest, "یادگار", "rare",
            "مینیاتور گرز افسانه‌ای فریدون و رستم", "token_gorz", "#d97706"),
        new("crest_simurgh_seal", "مُهرِ پَرِ سیمرغ", TreasuryCategories.RelicCrest, "یادگار", "epic",
            "نشان درخشان سیمرغ برای نمایش در گنجینه", "token_simurgh", "#1be4d4"),
        new("crest_jam_e_jam", "یادگارِ جامِ جَم", TreasuryCategories.RelicCrest, "یادگار", "legendary",
            "جام هفت‌خطِ کیخسرو با تذهیب فیروزه", "token_jam", "#facc15"),
        new("crest_arash_bow", "یادگارِ کمانِ آرش", TreasuryCategories.RelicCrest, "یادگار", "epic",
            "کمان مرزآفرینِ البرز تا جیحون", "token_arash", "#38bdf8"),
        new("crest_derafsh_kavian", "یادگارِ درفشِ کاویانی", TreasuryCategories.RelicCrest, "یادگار", "legendary",
            "نشانِ گوهرنشانِ آزادی و پیروزی", "token_derafsh", "#f43f5e"),
        new("crest_kiani_crown", "یادگارِ تاجِ کیانی", TreasuryCategories.RelicCrest, "یادگار", "legendary",
            "نماد شکوه شاهنامه در تالار فرماندهی", "token_jam", "#fde047"),
        new("crest_bazuband_tahmineh", "مُهرِ بازوبندِ تهمینه", TreasuryCategories.RelicCrest, "یادگار", "rare",
            "بازوبند یاقوت‌نشانِ سمنگان", "token_bazuband", "#ec4899"),
        new("crest_siavash_flame", "یادگارِ شعلهٔ سیاوش", TreasuryCategories.RelicCrest, "یادگار", "epic",
            "اخگر پاکِ بی‌گناهی و پهلوانی", "token_siavash", "#ff5638"),
        new("crest_siraf_compass", "قطب‌نمایِ بندرِ سیراف", TreasuryCategories.RelicCrest, "یادگار", "common",
            "یادگار دریانوردان راه شاهی", "token_jam", "#06b6d4"),
        new("crest_balkh_scroll", "طومارِ چاپارخانهٔ بلخ", TreasuryCategories.RelicCrest, "یادگار", "common",
            "مُهر رسمی چاپارهای شاهنشاهی", "token_rakhsh", "#cbd5e1"),
        new("crest_anahita_chalice", "ساغرِ کاریزِ آناهیتا", TreasuryCategories.RelicCrest, "یادگار", "rare",
            "یادگار آب‌های زلال و برکت سرزمین", "token_simurgh", "#38bdf8"),
        new("crest_mehr_sunstone", "سنگِ خورشیدِ آذرگاهِ مِهر", TreasuryCategories.RelicCrest, "یادگار", "rare",
            "یادگار پیمان و راستی در میدان", "token_gorz", "#fb923c"),
        new("crest_damavand_peak", "نشانِ قلهٔ دماوند", TreasuryCategories.RelicCrest, "یادگار", "epic",
            "نماد پایداری و بلندای البرز", "token_arash", "#94a3b8"),
        new("crest_persepolis_lion", "مُهرِ شیر و گاوِ پارسه", TreasuryCategories.RelicCrest, "یادگار", "legendary",
            "نقش برجستهٔ نوروز در تخت جمشید", "token_derafsh", "#f59e0b"),
        new("crest_nowruz_coin", "سکهٔ یادبودِ نوروز", TreasuryCategories.RelicCrest, "یادگار", "common",
            "سکهٔ تشریفاتی آغاز چرخهٔ بهاری", "token_jam", "#f4c85b"),
        new("event_damavand_crest", "تاجِ فاتحِ دیوِ سپید", TreasuryCategories.RelicCrest, "یادگار", "legendary",
            "نشان افتخار رویداد حماسی شبِ دیوِ سپید و قلهٔ دماوند", "tile_37_damavand", "#facc15"),

        // ================= 6. RAJAZ PACKS (8) — Shahnameh Battle Verse Packs =================
        new("rajaz_pack_classic", "بستهٔ رجزِ پهلوانیِ پایه", TreasuryCategories.RajazPack, "بسته رجزخوانی", "common",
            "ابیات برگزیدهٔ رستم و سهراب برای میدان نبرد", "token_gorz", "#f4c85b", IsDefault: true),
        new("rajaz_pack_rostam", "رجزهایِ جهان‌پهلوان رستم", TreasuryCategories.RajazPack, "بسته رجزخوانی", "rare",
            "ابیات حماسی رستمِ دستان در هفت‌خوان", "hero_rostam", "#f97316"),
        new("rajaz_pack_gordafarid", "رجزهایِ گردآفریدِ دلیر", TreasuryCategories.RajazPack, "بسته رجزخوانی", "rare",
            "ابیات پرشور بانوی دژ سپید", "hero_gordafarid", "#f43f5e"),
        new("rajaz_pack_kaykhosrow", "اندرزهایِ کیخسروِ دادگر", TreasuryCategories.RajazPack, "بسته رجزخوانی", "epic",
            "ابیات خردمندانهٔ بارگاه کیانی", "hero_kaykhosrow", "#1be4d4"),
        new("rajaz_pack_arash", "سوگندِ تیرِ آرش", TreasuryCategories.RajazPack, "بسته رجزخوانی", "epic",
            "ابیات حماسی مرزآفرینی در البرز", "hero_arash", "#38bdf8"),
        new("rajaz_pack_kaveh", "فریادِ درفشِ کاویانی", TreasuryCategories.RajazPack, "بسته رجزخوانی", "epic",
            "ابیات دادخواهی کاوهٔ آهنگر", "token_derafsh", "#ef4444"),
        new("rajaz_pack_simurgh", "ندایِ سیمرغِ البرز", TreasuryCategories.RajazPack, "بسته رجزخوانی", "legendary",
            "ابیات رازآلود و پرشکوه پر سیمرغ", "token_simurgh", "#a855f7"),
        new("rajaz_pack_nowruz", "تغزلِ بهار و نوروز", TreasuryCategories.RajazPack, "بسته رجزخوانی", "rare",
            "ابیات شادی و شادباش در آغاز دست", "token_jam", "#10b981")
    ];

    public static readonly IReadOnlyDictionary<string, TreasuryItemDefinition> ById =
        All.ToDictionary(i => i.Id, StringComparer.Ordinal);

    public static readonly IReadOnlySet<string> DefaultOwnedIds =
        All.Where(i => i.IsDefault).Select(i => i.Id).ToHashSet(StringComparer.Ordinal);

    public static TreasuryItemDefinition? Find(string? id) =>
        !string.IsNullOrWhiteSpace(id) && ById.TryGetValue(id.Trim(), out var def) ? def : null;
}
