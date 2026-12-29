using MolkEJam.Api.Localization;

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
    private static DailyQuestDefinition Q(
        string id, string difficulty, string metric, int target,
        int rewardGold, int rewardGems, int rewardFarrahXp, string imageKey) =>
        new(
            id,
            difficulty,
            ApiText.Get($"catalog.quests.daily.{id}.title"),
            ApiText.Get($"catalog.quests.daily.{id}.description"),
            metric,
            target,
            rewardGold,
            rewardGems,
            rewardFarrahXp,
            imageKey);

    public static readonly IReadOnlyList<DailyQuestDefinition> DailyQuests =
    [
        // Easy (5 quests) — completable in 1 valid match (Cycle >= 4 or Campaign)
        Q("q_easy_complete_1", "easy", "matches_completed", 1, 150, 0, 200, "tile_27_simurgh"),
        Q("q_easy_cycles_4", "easy", "cycles_played", 4, 180, 0, 220, "tile_39_persepolis"),
        Q("q_easy_survive_1", "easy", "survive_match", 1, 160, 0, 200, "tile_14_dezh_sepid"),
        Q("q_easy_props_2", "easy", "properties_owned", 2, 175, 0, 210, "tile_37_damavand"),
        Q("q_easy_laps_3", "easy", "laps_completed", 3, 170, 0, 200, "tile_27_simurgh"),

        // Medium (5 quests)
        Q("q_med_complete_2", "medium", "matches_completed", 2, 280, 0, 380, "tile_39_persepolis"),
        Q("q_med_win_1", "medium", "matches_won", 1, 300, 0, 400, "tile_14_dezh_sepid"),
        Q("q_med_haftkhan_3", "medium", "haft_khan_steps", 3, 260, 0, 360, "tile_27_simurgh"),
        Q("q_med_cycles_8", "medium", "cycles_played", 8, 290, 0, 370, "tile_37_damavand"),
        Q("q_med_caravanserai_3", "medium", "caravanserais_built", 3, 275, 0, 350, "tile_39_persepolis"),

        // Epic (5 quests)
        Q("q_epic_win_2", "epic", "matches_won", 2, 450, 5, 650, "tile_14_dezh_sepid"),
        Q("q_epic_badges_2", "epic", "farrah_badges_earned", 2, 500, 5, 680, "tile_27_simurgh"),
        Q("q_epic_fortress_1", "epic", "fortresses_built", 1, 480, 5, 620, "tile_39_persepolis"),
        Q("q_epic_cycles_12", "epic", "cycles_played", 12, 460, 5, 600, "tile_37_damavand"),
        Q("q_epic_networth_4000", "epic", "net_worth_total", 4000, 520, 5, 700, "tile_39_persepolis")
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

        void Add(string title, string desc, string cat, string icon, string metric, int target, int gold, int gems, int xp)
        {
            list.Add(new AchievementDefinition(
                Id: $"ach_{idx:D3}",
                TitleFa: title,
                DescriptionFa: desc,
                Category: cat,
                CategoryFa: ApiText.Get($"catalog.quests.achievements.categories.{cat}"),
                IconKey: icon,
                Metric: metric,
                Target: target,
                RewardGold: gold,
                RewardGems: gems,
                RewardFarrahXp: xp
            ));
            idx++;
        }

        void AddSeries(string titleGroup, string cat, string icon, string metric, int[] targets,
            Func<int, int> goldFn, Func<int, int> gemsFn, Func<int, int> xpFn)
        {
            var descTemplate = ApiText.Get($"catalog.quests.achievements.templates.{metric}");
            for (var i = 0; i < targets.Length; i++)
            {
                var t = targets[i];
                var title = ApiText.Get($"catalog.quests.achievements.titles.{titleGroup}.{i}");
                Add(title, string.Format(descTemplate, t), cat, icon, metric, t, goldFn(i), gemsFn(i), xpFn(i));
            }
        }

        // 1) Combat & Victory (20)
        AddSeries("match", "combat", "token_gorz", "matches_completed", [1, 3, 5, 10, 20, 35, 50, 75, 100, 150], i => 100 + i * 40, i => 2 + i * 2, i => 120 + i * 60);
        AddSeries("win", "combat", "token_derafsh", "matches_won", [1, 3, 5, 10, 20, 35, 50, 75, 100, 150], i => 150 + i * 50, i => 3 + i * 2, i => 180 + i * 75);

        // 2) Haft-Khan & Sepahr (20)
        AddSeries("cycle", "haft_khan", "token_jam", "cycles_played", [4, 12, 24, 48, 80, 120, 180, 250, 360, 500], i => 110 + i * 40, i => 2 + i * 2, i => 140 + i * 60);
        AddSeries("hk", "haft_khan", "token_rakhsh", "haft_khan_steps", [1, 4, 7, 14, 28, 49, 70, 105, 150, 210], i => 120 + i * 45, i => 3 + i * 2, i => 150 + i * 65);

        // 3) Empire & Building (20)
        AddSeries("prop", "empire", "token_arash", "properties_owned", [2, 5, 10, 20, 35, 50, 75, 110, 150, 220], i => 110 + i * 40, i => 2 + i * 2, i => 130 + i * 55);
        AddSeries("fort", "empire", "token_taj", "fortresses_built", [1, 2, 4, 7, 12, 20, 30, 45, 65, 100], i => 160 + i * 55, i => 4 + i * 2, i => 200 + i * 70);

        // 4) Wealth & Farrah Badges (20)
        AddSeries("wealth", "wealth", "token_taj", "net_worth_total", [1500, 3000, 6000, 12000, 25000, 50000, 90000, 150000, 250000, 400000], i => 120 + i * 45, i => 2 + i * 2, i => 140 + i * 60);
        AddSeries("badge", "wealth", "token_simurgh", "farrah_badges_earned", [1, 3, 6, 12, 20, 35, 50, 75, 110, 160], i => 150 + i * 50, i => 4 + i * 2, i => 180 + i * 70);

        // 5) 10 Shahnameh Heroes x 2 tiers each = 20
        (string Id, string Icon)[] heroes =
        [
            ("rakhsh", "token_rakhsh"),
            ("gorz", "token_gorz"),
            ("simurgh", "token_simurgh"),
            ("jam", "token_jam"),
            ("arash", "token_arash"),
            ("derafsh", "token_derafsh"),
            ("kaveh", "token_kaveh"),
            ("bazuband", "token_bazuband"),
            ("siavash", "token_siavash"),
            ("taj", "token_taj")
        ];
        foreach (var (heroId, icon) in heroes)
        {
            var heroFa = ApiText.Get($"catalog.quests.achievements.hero_names.{heroId}");
            Add(
                ApiText.Format("catalog.quests.achievements.templates.hero_play_title", heroFa),
                ApiText.Format("catalog.quests.achievements.templates.hero_play_desc", heroFa),
                "heroes", icon, $"hero_play_{heroId}", 1, 140, 3, 160);
            Add(
                ApiText.Format("catalog.quests.achievements.templates.hero_win_title", heroFa),
                ApiText.Format("catalog.quests.achievements.templates.hero_win_desc", heroFa),
                "heroes", icon, $"hero_win_{heroId}", 5, 350, 8, 450);
        }

        // 6) Endurance & Discipline (20)
        AddSeries("survive", "endurance", "token_kaveh", "survive_match", [1, 3, 7, 15, 30, 50, 75, 100, 140, 200], i => 110 + i * 40, i => 2 + i * 2, i => 130 + i * 55);
        AddSeries("clean", "endurance", "token_bazuband", "clean_match", [1, 3, 6, 12, 25, 40, 60, 85, 120, 175], i => 120 + i * 40, i => 3 + i * 2, i => 150 + i * 55);

        // 7) Mastery & Campaign & Caravanserais (20)
        AddSeries("lap", "mastery", "token_siavash", "laps_completed", [4, 12, 25, 50, 90, 140, 200, 300, 420, 600], i => 115 + i * 40, i => 2 + i * 2, i => 140 + i * 55);
        AddSeries("cara", "mastery", "token_simurgh", "caravanserais_built", [2, 6, 15, 30, 50, 80, 120, 175, 250, 360], i => 125 + i * 45, i => 3 + i * 2, i => 155 + i * 60);

        if (list.Count != 140)
            throw new InvalidOperationException($"Achievement catalog must have exactly 140 entries, found {list.Count}.");

        return list;
    }
}
