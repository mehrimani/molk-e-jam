namespace MolkEJam.Engine;

public sealed record CampaignTileOwnership(int TileId, int Level = 0);

public sealed record CampaignBotSetup(
    string Name,
    string TokenId,
    string AiDifficulty,
    int StartingMoney,
    IReadOnlyList<CampaignTileOwnership> OwnedTiles,
    int StartingPosition = 0,
    int StartingHaftKhan = 0,
    int StartingFarrahBadges = 0
);

public sealed record CampaignChapterDef(
    int Chapter,
    string Title,
    string Subtitle,
    string ObjectiveTitle,
    string Description,
    string TileAssetKey,
    int RewardTreasuryGold,
    int RewardFarrahXp,
    int PlayerStartingMoney,
    int PlayerStartingPosition,
    int PlayerStartingHaftKhan,
    int PlayerStartingFarrahBadges,
    int PlayerStartingTaxImmunity,
    IReadOnlyList<CampaignTileOwnership> PlayerOwnedTiles,
    IReadOnlyList<CampaignBotSetup> Opponents
);

public static class CampaignScenarios
{
    public const int TotalChapters = 7;

    public static IReadOnlyList<CampaignChapterDef> Chapters { get; } =
    [
        new CampaignChapterDef(
            Chapter: 1,
            Title: "خوان اول: نبرد رخش و شیر",
            Subtitle: "آزمونِ دشتِ نیزار",
            ObjectiveTitle: "غلبه بر شیرِ بیشه با برتری فَرّه یا ورشکستگی حریف",
            Description: "در نخستین منزلِ کارزارِ هفت‌خوان، شیرِ بیشه راهِ کاروان را بسته است. با برتری زرِ کیانی و سرزمین آغازین، میدان را در دست بگیرید.",
            TileAssetKey: "tile_01_tous",
            RewardTreasuryGold: 150,
            RewardFarrahXp: 100,
            PlayerStartingMoney: 1600,
            PlayerStartingPosition: 0,
            PlayerStartingHaftKhan: 0,
            PlayerStartingFarrahBadges: 0,
            PlayerStartingTaxImmunity: 0,
            PlayerOwnedTiles: [new CampaignTileOwnership(1)],
            Opponents:
            [
                new CampaignBotSetup(
                    Name: "شیرِ بیشه",
                    TokenId: "gorz",
                    AiDifficulty: "easy",
                    StartingMoney: 1200,
                    OwnedTiles: []
                )
            ]
        ),
        new CampaignChapterDef(
            Chapter: 2,
            Title: "خوان دوم: گذر از بیابان بی‌آب",
            Subtitle: "تشنگیِ دشتِ سوزان",
            ObjectiveTitle: "تصاحب راه‌های شاهی و شکستِ سرابِ کویر",
            Description: "در گرمای کویر، کنترل راه‌های شاهی رمز بقاست. هر دو پهلوان یک راهِ شاهی در اختیار دارند؛ با مدیریت زرِ کیانی بر رقیب چیره شوید.",
            TileAssetKey: "tile_05_balkh",
            RewardTreasuryGold: 200,
            RewardFarrahXp: 150,
            PlayerStartingMoney: 1400,
            PlayerStartingPosition: 5,
            PlayerStartingHaftKhan: 0,
            PlayerStartingFarrahBadges: 0,
            PlayerStartingTaxImmunity: 0,
            PlayerOwnedTiles: [new CampaignTileOwnership(5)],
            Opponents:
            [
                new CampaignBotSetup(
                    Name: "سرابِ کویر",
                    TokenId: "arash",
                    AiDifficulty: "normal",
                    StartingMoney: 1500,
                    OwnedTiles: [new CampaignTileOwnership(15)],
                    StartingPosition: 15
                )
            ]
        ),
        new CampaignChapterDef(
            Chapter: 3,
            Title: "خوان سوم: کشتن اژدها",
            Subtitle: "کمربندِ آتش در نیمه‌شب",
            ObjectiveTitle: "درهم‌شکستن اژدهای شب و پاسدارِ گذرگاه",
            Description: "اژدهای شب سرزمین‌های آغازین را زیر چنگال گرفته است. با تکیه بر کاریزِ آناهیتا و رَزمِ پهلوانی، مسیر را بگشایید.",
            TileAssetKey: "tile_12_anahita",
            RewardTreasuryGold: 250,
            RewardFarrahXp: 200,
            PlayerStartingMoney: 1500,
            PlayerStartingPosition: 0,
            PlayerStartingHaftKhan: 1,
            PlayerStartingFarrahBadges: 0,
            PlayerStartingTaxImmunity: 0,
            PlayerOwnedTiles: [new CampaignTileOwnership(12)],
            Opponents:
            [
                new CampaignBotSetup(
                    Name: "اژدهای شب",
                    TokenId: "kaveh",
                    AiDifficulty: "normal",
                    StartingMoney: 1450,
                    OwnedTiles: [new CampaignTileOwnership(6), new CampaignTileOwnership(8)]
                ),
                new CampaignBotSetup(
                    Name: "پاسدارِ گذرگاه",
                    TokenId: "bazuband",
                    AiDifficulty: "easy",
                    StartingMoney: 1300,
                    OwnedTiles: [new CampaignTileOwnership(3)]
                )
            ]
        ),
        new CampaignChapterDef(
            Chapter: 4,
            Title: "خوان چهارم: زنِ جادو",
            Subtitle: "چشمهٔ افسون و فریب",
            ObjectiveTitle: "غلبه بر زنِ جادو و سایهٔ سحر در میدانِ پُرتنش",
            Description: "زنِ جادو بر سرزمین‌های میانی سایه افکنده است؛ اما شما با مصونیتِ مالیاتی آغاز می‌کنید تا از دام افسون بگریزید.",
            TileAssetKey: "tile_14_dezh_sepid",
            RewardTreasuryGold: 300,
            RewardFarrahXp: 250,
            PlayerStartingMoney: 1450,
            PlayerStartingPosition: 0,
            PlayerStartingHaftKhan: 1,
            PlayerStartingFarrahBadges: 0,
            PlayerStartingTaxImmunity: 1,
            PlayerOwnedTiles: [new CampaignTileOwnership(14)],
            Opponents:
            [
                new CampaignBotSetup(
                    Name: "زنِ جادو",
                    TokenId: "jam",
                    AiDifficulty: "normal",
                    StartingMoney: 1550,
                    OwnedTiles: [new CampaignTileOwnership(11), new CampaignTileOwnership(13)]
                ),
                new CampaignBotSetup(
                    Name: "سایهٔ سحر",
                    TokenId: "simurgh",
                    AiDifficulty: "normal",
                    StartingMoney: 1450,
                    OwnedTiles: [new CampaignTileOwnership(16), new CampaignTileOwnership(18)]
                )
            ]
        ),
        new CampaignChapterDef(
            Chapter: 5,
            Title: "خوان پنجم: گرفتن اولاد مرزبان",
            Subtitle: "دروازه‌های مازندران",
            ObjectiveTitle: "مغلوب کردن اولادِ مرزبانِ استاد و نگهبانِ مازندران",
            Description: "اولادِ مرزبان، فرماندهٔ زبدهٔ دیوان، بر مرزهای مازندران تسلط دارد. با کاروانسراهای هوشمندانه و رَزمِ پهلوانی، او را به زانو درآورید.",
            TileAssetKey: "tile_21_mazandaran",
            RewardTreasuryGold: 350,
            RewardFarrahXp: 300,
            PlayerStartingMoney: 1400,
            PlayerStartingPosition: 10,
            PlayerStartingHaftKhan: 2,
            PlayerStartingFarrahBadges: 0,
            PlayerStartingTaxImmunity: 0,
            PlayerOwnedTiles: [new CampaignTileOwnership(21), new CampaignTileOwnership(23)],
            Opponents:
            [
                new CampaignBotSetup(
                    Name: "اولادِ مرزبان",
                    TokenId: "taj",
                    AiDifficulty: "master",
                    StartingMoney: 1650,
                    OwnedTiles: [new CampaignTileOwnership(25), new CampaignTileOwnership(26)],
                    StartingPosition: 20
                ),
                new CampaignBotSetup(
                    Name: "نگهبانِ مازندران",
                    TokenId: "siavash",
                    AiDifficulty: "normal",
                    StartingMoney: 1400,
                    OwnedTiles: [new CampaignTileOwnership(24)]
                )
            ]
        ),
        new CampaignChapterDef(
            Chapter: 6,
            Title: "خوان ششم: نبرد با ارژنگ دیو",
            Subtitle: "اردوگاهِ دیوانِ مازندران",
            ObjectiveTitle: "پیروزی در نبردِ چهارنفره برابر ارژنگ دیو و سپاهیانش",
            Description: "ارژنگ دیو با دو سردار خود گرداگرد میدان را گرفته‌اند. با بهره‌گیری از فَرّهٔ ویژه و ساخت دژِ شاهی، سپاه دیوان را درهم بشکنید.",
            TileAssetKey: "tile_27_simurgh",
            RewardTreasuryGold: 450,
            RewardFarrahXp: 400,
            PlayerStartingMoney: 1550,
            PlayerStartingPosition: 20,
            PlayerStartingHaftKhan: 2,
            PlayerStartingFarrahBadges: 0,
            PlayerStartingTaxImmunity: 0,
            PlayerOwnedTiles: [new CampaignTileOwnership(27), new CampaignTileOwnership(29)],
            Opponents:
            [
                new CampaignBotSetup(
                    Name: "ارژنگ دیو",
                    TokenId: "gorz",
                    AiDifficulty: "master",
                    StartingMoney: 1750,
                    OwnedTiles: [new CampaignTileOwnership(31), new CampaignTileOwnership(32)],
                    StartingHaftKhan: 2
                ),
                new CampaignBotSetup(
                    Name: "سردارِ دیوان",
                    TokenId: "kaveh",
                    AiDifficulty: "normal",
                    StartingMoney: 1500,
                    OwnedTiles: [new CampaignTileOwnership(19)]
                ),
                new CampaignBotSetup(
                    Name: "طلایه‌دارِ شب",
                    TokenId: "arash",
                    AiDifficulty: "normal",
                    StartingMoney: 1450,
                    OwnedTiles: [new CampaignTileOwnership(35)]
                )
            ]
        ),
        new CampaignChapterDef(
            Chapter: 7,
            Title: "خوان هفتم: دیوِ سپید",
            Subtitle: "غارِ تاریکِ دماوند",
            ObjectiveTitle: "فتح خوان پایانی و شکستِ دیوِ سپید برای آزادیِ کاووس‌شاه",
            Description: "دیوِ سپید با یک نشانِ فَرّهٔ ایزدی و دژهای پرقدرت در دماوند و تخت‌جمشید در انتظار است. تمام هنرِ پهلوانی خود را برای پیروزی نهایی به کار گیرید.",
            TileAssetKey: "tile_37_damavand",
            RewardTreasuryGold: 600,
            RewardFarrahXp: 500,
            PlayerStartingMoney: 1700,
            PlayerStartingPosition: 0,
            PlayerStartingHaftKhan: 3,
            PlayerStartingFarrahBadges: 1,
            PlayerStartingTaxImmunity: 0,
            PlayerOwnedTiles: [new CampaignTileOwnership(31), new CampaignTileOwnership(32)],
            Opponents:
            [
                new CampaignBotSetup(
                    Name: "دیوِ سپید",
                    TokenId: "taj",
                    AiDifficulty: "master",
                    StartingMoney: 1900,
                    OwnedTiles: [new CampaignTileOwnership(37, Level: 1), new CampaignTileOwnership(39, Level: 1)],
                    StartingPosition: 20,
                    StartingHaftKhan: 3,
                    StartingFarrahBadges: 1
                ),
                new CampaignBotSetup(
                    Name: "جادوگرِ مازندران",
                    TokenId: "jam",
                    AiDifficulty: "master",
                    StartingMoney: 1600,
                    OwnedTiles: [new CampaignTileOwnership(34)]
                ),
                new CampaignBotSetup(
                    Name: "سپهبدِ تاریکی",
                    TokenId: "bazuband",
                    AiDifficulty: "normal",
                    StartingMoney: 1500,
                    OwnedTiles: [new CampaignTileOwnership(28)]
                )
            ]
        )
    ];

    public static CampaignChapterDef GetChapter(int chapter)
    {
        if (chapter < 1 || chapter > TotalChapters)
            throw new ArgumentOutOfRangeException(nameof(chapter), chapter, "شمارهٔ خوانِ کارزار باید بین ۱ تا ۷ باشد.");

        return Chapters[chapter - 1];
    }
}
