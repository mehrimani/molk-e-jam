namespace MolkEJam.Api.Services;

public sealed record DailyQuestDefinition(
    string Id,
    string Difficulty, // "easy" | "medium" | "epic"
    string TitleFa,
    string DescriptionFa,
    string Metric,
    int Target,
    int RewardGold,
    int RewardGems,
    int RewardFarrahXp,
    string ImageKey
);

public sealed record AchievementDefinition(
    string Id,
    string TitleFa,
    string DescriptionFa,
    string Category,
    string CategoryFa,
    string IconKey,
    string Metric,
    int Target,
    int RewardGold,
    int RewardGems,
    int RewardFarrahXp
);

public static class QuestsAndAchievementsCatalog
{
    public static readonly IReadOnlyList<DailyQuestDefinition> DailyQuests =
    [
        // Easy (5 quests) — completable in 1 valid match (Cycle >= 4 or Campaign)
        new("q_easy_complete_1", "easy", "آغازِ میدان", "۱ دستِ معتبر آنلاین یا کارزارِ هفت‌خوان را به پایان برسانید.", "matches_completed", 1, 150, 0, 200, "tile_27_simurgh"),
        new("q_easy_cycles_4", "easy", "گذر از چهار سپهر", "در مجموع ۴ سپهرِ کیانی در دست‌های معتبر بپیمایید.", "cycles_played", 4, 180, 0, 220, "tile_39_persepolis"),
        new("q_easy_survive_1", "easy", "پهلوانِ استوار", "۱ دستِ معتبر را بدون ورشکستگی به پایان برسانید.", "survive_match", 1, 160, 0, 200, "tile_14_dezh_sepid"),
        new("q_easy_props_2", "easy", "مرزبانِ تازه‌کار", "در پایان دست‌های معتبر دست‌کم ۲ سرزمین در مرزبانی داشته باشید.", "properties_owned", 2, 175, 0, 210, "tile_37_damavand"),
        new("q_easy_laps_3", "easy", "گردشِ نوروز", "۳ دورِ کامل صفحه در دست‌های معتبر ثبت کنید.", "laps_completed", 3, 170, 0, 200, "tile_27_simurgh"),

        // Medium (5 quests)
        new("q_med_complete_2", "medium", "آزمونِ دوگانه", "۲ دستِ معتبر آنلاین یا کارزارِ هفت‌خوان را به پایان برسانید.", "matches_completed", 2, 280, 0, 380, "tile_39_persepolis"),
        new("q_med_win_1", "medium", "پیروزیِ پهلوانی", "در ۱ دستِ معتبر پیروز شوید.", "matches_won", 1, 300, 0, 400, "tile_14_dezh_sepid"),
        new("q_med_haftkhan_3", "medium", "صعود در هفت‌خوان", "در مجموع ۳ پله در نردبانِ هفت‌خوان صعود کنید.", "haft_khan_steps", 3, 260, 0, 360, "tile_27_simurgh"),
        new("q_med_cycles_8", "medium", "نگهبانِ سپهر", "در مجموع ۸ سپهرِ کیانی در دست‌های معتبر ثبت کنید.", "cycles_played", 8, 290, 0, 370, "tile_37_damavand"),
        new("q_med_caravanserai_3", "medium", "آبادگرِ راهِ شاهی", "در پایان دست‌های معتبر مجموعاً ۳ کاروانسرا برپا داشته باشید.", "caravanserais_built", 3, 275, 0, 350, "tile_39_persepolis"),

        // Epic (5 quests)
        new("q_epic_win_2", "epic", "فرمانروایِ مُلکِ جَم", "در ۲ دستِ معتبر پیروز شوید.", "matches_won", 2, 450, 5, 650, "tile_14_dezh_sepid"),
        new("q_epic_badges_2", "epic", "دارندهٔ نشانِ فَرّه", "در مجموع ۲ نشانِ فَرّهٔ ایزدی در دست‌های معتبر به دست آورید.", "farrah_badges_earned", 2, 500, 5, 680, "tile_27_simurgh"),
        new("q_epic_fortress_1", "epic", "سازندهٔ دژِ شاهی", "دست‌کم ۱ دژِ شاهی در دست‌های معتبر برپا کنید.", "fortresses_built", 1, 480, 5, 620, "tile_39_persepolis"),
        new("q_epic_cycles_12", "epic", "استوار تا سپهرِ دوازدهم", "در مجموع ۱۲ سپهرِ کیانی در دست‌های معتبر بپیمایید.", "cycles_played", 12, 460, 5, 600, "tile_37_damavand"),
        new("q_epic_networth_4000", "epic", "خزانه‌دارِ کیانی", "مجموع ثروت پایانی ۴۰۰۰ زرِ کیانی در دست‌های معتبر ثبت کنید.", "net_worth_total", 4000, 520, 5, 700, "tile_39_persepolis")
    ];

    public static readonly IReadOnlyDictionary<string, DailyQuestDefinition> DailyQuestsById =
        DailyQuests.ToDictionary(q => q.Id, StringComparer.Ordinal);

    public static readonly IReadOnlyList<AchievementDefinition> Achievements = Build140Achievements();

    public static readonly IReadOnlyDictionary<string, AchievementDefinition> AchievementsById =
        Achievements.ToDictionary(a => a.Id, StringComparer.Ordinal);

    private static IReadOnlyList<AchievementDefinition> Build140Achievements()
    {
        var list = new List<AchievementDefinition>(140);
        var idx = 1;

        void Add(string title, string desc, string cat, string catFa, string icon, string metric, int target, int gold, int gems, int xp)
        {
            list.Add(new AchievementDefinition(
                Id: $"ach_{idx:D3}",
                TitleFa: title,
                DescriptionFa: desc,
                Category: cat,
                CategoryFa: catFa,
                IconKey: icon,
                Metric: metric,
                Target: target,
                RewardGold: gold,
                RewardGems: gems,
                RewardFarrahXp: xp
            ));
            idx++;
        }

        // 1) Combat & Victory (20)
        int[] matchTargets = [1, 3, 5, 10, 20, 35, 50, 75, 100, 150];
        string[] matchTitles = ["نخستین گام در میدان", "رزم‌آزموده", "سوارِ پنج‌نبرد", "دلیرِ ده‌نبرد", "پهلوانِ بیست‌میدان", "سردارِ پُرنبرد", "سپهبدِ پنجاه‌دست", "کهنه‌سوارِ ایران", "صدنبردِ جاویدان", "افسانهٔ میدان‌ها"];
        for (var i = 0; i < matchTargets.Length; i++)
        {
            var t = matchTargets[i];
            Add(matchTitles[i], $"{t} دستِ معتبر آنلاین یا کارزارِ هفت‌خوان را به پایان برسانید.", "combat", "رَزم و پیروزی", "token_gorz", "matches_completed", t, 100 + i * 40, 2 + i * 2, 120 + i * 60);
        }

        int[] winTargets = [1, 3, 5, 10, 20, 35, 50, 75, 100, 150];
        string[] winTitles = ["نخستین پیروزی", "فاتحِ سه‌گانه", "پیروزِ پنج‌میدان", "دیوکشِ نامدار", "شاه‌سوارِ پیروز", "سالارِ نبردها", "جهان‌پهلوانِ پیروزی", "تاج‌بخشِ میدان", "صدپیروزیِ زرین", "پادشاهِ شکست‌ناپذیر"];
        for (var i = 0; i < winTargets.Length; i++)
        {
            var t = winTargets[i];
            Add(winTitles[i], $"در {t} دستِ معتبر پیروز شوید.", "combat", "رَزم و پیروزی", "token_derafsh", "matches_won", t, 150 + i * 50, 3 + i * 2, 180 + i * 75);
        }

        // 2) Haft-Khan & Sepahr (20)
        int[] cycleTargets = [4, 12, 24, 48, 80, 120, 180, 250, 360, 500];
        string[] cycleTitles = ["گذر از سپهر چهارم", "گردشگرِ سپهرِ کیانی", "نگهبانِ دو چرخه", "اخترشناسِ میدان", "سپهرنوردِ کهن", "سالارِ چرخه‌ها", "پاسدارِ زمان", "گردونه‌رانِ کیانی", "همگامِ افلاک", "جاودانِ سپهرِ کیانی"];
        for (var i = 0; i < cycleTargets.Length; i++)
        {
            var t = cycleTargets[i];
            Add(cycleTitles[i], $"در مجموع {t} سپهرِ کیانی در دست‌های معتبر بپیمایید.", "haft_khan", "هفت‌خوان و سپهر", "token_jam", "cycles_played", t, 110 + i * 40, 2 + i * 2, 140 + i * 60);
        }

        int[] hkTargets = [1, 4, 7, 14, 28, 49, 70, 105, 150, 210];
        string[] hkTitles = ["خوانِ نخست", "گذر از خوان چهارم", "فتحِ هفت‌خوان", "دو هفت‌خوانِ رستم", "چهار هفت‌خوانِ پهلوانی", "هفت‌درهفتِ اساطیری", "راهنمایِ مازندران", "شیربیشهٔ هفت‌خوان", "آزمون‌دیدهٔ زابل", "استادِ جاودانِ هفت‌خوان"];
        for (var i = 0; i < hkTargets.Length; i++)
        {
            var t = hkTargets[i];
            Add(hkTitles[i], $"در مجموع {t} پله در نردبانِ هفت‌خوان صعود کنید.", "haft_khan", "هفت‌خوان و سپهر", "token_rakhsh", "haft_khan_steps", t, 120 + i * 45, 3 + i * 2, 150 + i * 65);
        }

        // 3) Empire & Building (20)
        int[] propTargets = [2, 5, 10, 20, 35, 50, 75, 110, 150, 220];
        string[] propTitles = ["مرزبانِ نخستین", "پاسدارِ پنج‌سرزمین", "اربابِ ده‌شهر", "گسترش‌گرِ ایران‌شهر", "مرزآفرینِ کیانی", "فرماندارِ پنجاه‌سرزمین", "کشورگشایِ نامدار", "نگهدارندهٔ مرزها", "صاحب‌مُلکِ بزرگ", "شهریارِ چهل‌سرزمین"];
        for (var i = 0; i < propTargets.Length; i++)
        {
            var t = propTargets[i];
            Add(propTitles[i], $"در پایان دست‌های معتبر مجموعاً {t} سرزمین در مرزبانی داشته باشید.", "empire", "سرزمین و آبادی", "token_arash", "properties_owned", t, 110 + i * 40, 2 + i * 2, 130 + i * 55);
        }

        int[] fortTargets = [1, 2, 4, 7, 12, 20, 30, 45, 65, 100];
        string[] fortTitles = ["نخستین دژِ شاهی", "معمارِ دو دژ", "برپادارندهٔ دژها", "استادِ بارو و برج", "سازندهٔ دژِ سپید", "نگهبانِ بیست‌دژ", "معمارِ تختِ جمشید", "بنیان‌گذارِ ارگ‌ها", "شاه‌معمارِ ایران", "جاویدان‌سازِ دژهای شاهی"];
        for (var i = 0; i < fortTargets.Length; i++)
        {
            var t = fortTargets[i];
            Add(fortTitles[i], $"در مجموع {t} دژِ شاهی در دست‌های معتبر برپا کنید.", "empire", "سرزمین و آبادی", "token_taj", "fortresses_built", t, 160 + i * 55, 4 + i * 2, 200 + i * 70);
        }

        // 4) Wealth & Farrah Badges (20)
        int[] wealthTargets = [1500, 3000, 6000, 12000, 25000, 50000, 90000, 150000, 250000, 400000];
        string[] wealthTitles = ["گنجینهٔ آغازین", "خزانهٔ پررونق", "بازرگانِ راهِ شاهی", "توانگرِ ایران‌شهر", "گنجورِ کیانی", "صاحبِ خزانهٔ زرین", "ثروتمندِ هفت‌اقلیم", "گنجِ بادآورد", "گنجِ شایگان", "خزانه‌دارِ جاودانِ جَم"];
        for (var i = 0; i < wealthTargets.Length; i++)
        {
            var t = wealthTargets[i];
            Add(wealthTitles[i], $"مجموع ثروت پایانی {t} زرِ کیانی در دست‌های معتبر ثبت کنید.", "wealth", "گنج و خزانه", "token_taj", "net_worth_total", t, 120 + i * 45, 2 + i * 2, 140 + i * 60);
        }

        int[] badgeTargets = [1, 3, 6, 12, 20, 35, 50, 75, 110, 160];
        string[] badgeTitles = ["پرتوِ فَرّهٔ ایزدی", "سه‌نشانِ پیروزی", "فَرّه‌مندِ نامدار", "نگهبانِ فَرّه", "تابانِ بیست‌نشان", "سرورِ فَرّهٔ کیانی", "خورشیدِ پنجاه‌نشان", "برگزیدهٔ ایزدی", "درخشندهٔ صدونه‌نشان", "تجسمِ فَرّهٔ ایزدی"];
        for (var i = 0; i < badgeTargets.Length; i++)
        {
            var t = badgeTargets[i];
            Add(badgeTitles[i], $"در مجموع {t} نشانِ فَرّهٔ ایزدی در دست‌های معتبر کسب کنید.", "wealth", "گنج و خزانه", "token_simurgh", "farrah_badges_earned", t, 150 + i * 50, 4 + i * 2, 180 + i * 70);
        }

        // 5) 10 Shahnameh Heroes x 2 tiers each = 20
        (string Id, string NameFa, string Icon)[] heroes =
        [
            ("rakhsh", "رخشِ رستم", "token_rakhsh"),
            ("gorz", "گرزِ گاوسار", "token_gorz"),
            ("simurgh", "پَرِ سیمرغ", "token_simurgh"),
            ("jam", "جامِ جَم", "token_jam"),
            ("arash", "کمانِ آرش", "token_arash"),
            ("derafsh", "درفشِ کاویانی", "token_derafsh"),
            ("kaveh", "پتکِ کاوه", "token_kaveh"),
            ("bazuband", "بازوبندِ سهراب", "token_bazuband"),
            ("siavash", "آتشِ سیاوش", "token_siavash"),
            ("taj", "تاجِ کیانی", "token_taj")
        ];
        foreach (var (heroId, heroFa, icon) in heroes)
        {
            Add($"همراهِ {heroFa}", $"۱ دستِ معتبر را با مهرهٔ {heroFa} به پایان برسانید.", "heroes", "پهلوانانِ شاهنامه", icon, $"hero_play_{heroId}", 1, 140, 3, 160);
            Add($"قهرمانِ {heroFa}", $"در ۵ دستِ معتبر با مهرهٔ {heroFa} پیروز شوید.", "heroes", "پهلوانانِ شاهنامه", icon, $"hero_win_{heroId}", 5, 350, 8, 450);
        }

        // 6) Endurance & Discipline (20)
        int[] surviveTargets = [1, 3, 7, 15, 30, 50, 75, 100, 140, 200];
        string[] surviveTitles = ["ایستادگیِ نخست", "پابرجایِ میدان", "سخت‌جانِ هفت‌میدان", "بی‌گزند در پانزده‌دست", "سپرِ پولادین", "پایدارِ پنجاه‌میدان", "کوهِ دماوند", "رویین‌تنِ اسفندیار", "استوارِ بی‌همتا", "پهلوانِ شکست‌ناپذیر"];
        for (var i = 0; i < surviveTargets.Length; i++)
        {
            var t = surviveTargets[i];
            Add(surviveTitles[i], $"{t} دستِ معتبر را بدون ورشکستگی به پایان برسانید.", "endurance", "پایداری در میدان", "token_kaveh", "survive_match", t, 110 + i * 40, 2 + i * 2, 130 + i * 55);
        }

        int[] cleanTargets = [1, 3, 6, 12, 25, 40, 60, 85, 120, 175];
        string[] cleanTitles = ["حضورِ کامل", "پهلوانِ منضبط", "بی‌وقفه در شش‌میدان", "فرماندهٔ هشیار", "بیدارِ بیست‌وپنج‌نبرد", "نگهبانِ نوبت", "سردارِ وقت‌شناس", "بی‌غیبت در میدان", "پاسدارِ آیینِ رَزم", "اسطورهٔ حضورِ کامل"];
        for (var i = 0; i < cleanTargets.Length; i++)
        {
            var t = cleanTargets[i];
            Add(cleanTitles[i], $"{t} دستِ معتبر را بدون فعال‌شدنِ جانشینِ خودکار به پایان برسانید.", "endurance", "پایداری در میدان", "token_bazuband", "clean_match", t, 120 + i * 40, 3 + i * 2, 150 + i * 55);
        }

        // 7) Mastery & Campaign & Caravanserais (20)
        int[] lapTargets = [4, 12, 25, 50, 90, 140, 200, 300, 420, 600];
        string[] lapTitles = ["چهار نوروز", "دوازده نوروزِ پهلوانی", "مسافرِ جادهٔ ابریشم", "چاپارِ تیزرو", "رهنوردِ نوددور", "پیکِ شاهنشاهی", "جهانگردِ دویست‌دور", "همسفرِ رخش", "سوارِ چهارصددور", "جاویدانِ درگاهِ نوروز"];
        for (var i = 0; i < lapTargets.Length; i++)
        {
            var t = lapTargets[i];
            Add(lapTitles[i], $"در مجموع {t} دورِ کامل صفحه در دست‌های معتبر ثبت کنید.", "mastery", "استادیِ مُلکِ جَم", "token_siavash", "laps_completed", t, 115 + i * 40, 2 + i * 2, 140 + i * 55);
        }

        int[] caraTargets = [2, 6, 15, 30, 50, 80, 120, 175, 250, 360];
        string[] caraTitles = ["نخستین کاروانسراها", "پناهگاهِ مسافران", "آبادگرِ پانزده‌کاروانسرا", "سازندهٔ راه‌های شاهی", "معمارِ پنجاه‌کاروانسرا", "رونق‌بخشِ کاروان‌ها", "بنیان‌گذارِ شهرها", "آبادکنندهٔ ایران‌شهر", "استادِ دویست‌وپنجاه‌کاروانسرا", "شهریارِ آبادانی"];
        for (var i = 0; i < caraTargets.Length; i++)
        {
            var t = caraTargets[i];
            Add(caraTitles[i], $"در پایان دست‌های معتبر مجموعاً {t} کاروانسرا برپا داشته باشید.", "mastery", "استادیِ مُلکِ جَم", "token_simurgh", "caravanserais_built", t, 125 + i * 45, 3 + i * 2, 155 + i * 60);
        }

        if (list.Count != 140)
            throw new InvalidOperationException($"Achievement catalog must have exactly 140 entries, found {list.Count}.");

        return list;
    }
}
