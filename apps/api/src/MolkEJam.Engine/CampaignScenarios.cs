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
            Title: EngineLocalizer.Get("campaign.chapters.1.title"),
            Subtitle: EngineLocalizer.Get("campaign.chapters.1.subtitle"),
            ObjectiveTitle: EngineLocalizer.Get("campaign.chapters.1.objective"),
            Description: EngineLocalizer.Get("campaign.chapters.1.description"),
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
                    Name: EngineLocalizer.Get("campaign.chapters.1.opponents.0"),
                    TokenId: "gorz",
                    AiDifficulty: "easy",
                    StartingMoney: 1200,
                    OwnedTiles: []
                )
            ]
        ),
        new CampaignChapterDef(
            Chapter: 2,
            Title: EngineLocalizer.Get("campaign.chapters.2.title"),
            Subtitle: EngineLocalizer.Get("campaign.chapters.2.subtitle"),
            ObjectiveTitle: EngineLocalizer.Get("campaign.chapters.2.objective"),
            Description: EngineLocalizer.Get("campaign.chapters.2.description"),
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
                    Name: EngineLocalizer.Get("campaign.chapters.2.opponents.0"),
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
            Title: EngineLocalizer.Get("campaign.chapters.3.title"),
            Subtitle: EngineLocalizer.Get("campaign.chapters.3.subtitle"),
            ObjectiveTitle: EngineLocalizer.Get("campaign.chapters.3.objective"),
            Description: EngineLocalizer.Get("campaign.chapters.3.description"),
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
                    Name: EngineLocalizer.Get("campaign.chapters.3.opponents.0"),
                    TokenId: "kaveh",
                    AiDifficulty: "normal",
                    StartingMoney: 1450,
                    OwnedTiles: [new CampaignTileOwnership(6), new CampaignTileOwnership(8)]
                ),
                new CampaignBotSetup(
                    Name: EngineLocalizer.Get("campaign.chapters.3.opponents.1"),
                    TokenId: "bazuband",
                    AiDifficulty: "easy",
                    StartingMoney: 1300,
                    OwnedTiles: [new CampaignTileOwnership(3)]
                )
            ]
        ),
        new CampaignChapterDef(
            Chapter: 4,
            Title: EngineLocalizer.Get("campaign.chapters.4.title"),
            Subtitle: EngineLocalizer.Get("campaign.chapters.4.subtitle"),
            ObjectiveTitle: EngineLocalizer.Get("campaign.chapters.4.objective"),
            Description: EngineLocalizer.Get("campaign.chapters.4.description"),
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
                    Name: EngineLocalizer.Get("campaign.chapters.4.opponents.0"),
                    TokenId: "jam",
                    AiDifficulty: "normal",
                    StartingMoney: 1550,
                    OwnedTiles: [new CampaignTileOwnership(11), new CampaignTileOwnership(13)]
                ),
                new CampaignBotSetup(
                    Name: EngineLocalizer.Get("campaign.chapters.4.opponents.1"),
                    TokenId: "simurgh",
                    AiDifficulty: "normal",
                    StartingMoney: 1450,
                    OwnedTiles: [new CampaignTileOwnership(16), new CampaignTileOwnership(18)]
                )
            ]
        ),
        new CampaignChapterDef(
            Chapter: 5,
            Title: EngineLocalizer.Get("campaign.chapters.5.title"),
            Subtitle: EngineLocalizer.Get("campaign.chapters.5.subtitle"),
            ObjectiveTitle: EngineLocalizer.Get("campaign.chapters.5.objective"),
            Description: EngineLocalizer.Get("campaign.chapters.5.description"),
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
                    Name: EngineLocalizer.Get("campaign.chapters.5.opponents.0"),
                    TokenId: "taj",
                    AiDifficulty: "master",
                    StartingMoney: 1650,
                    OwnedTiles: [new CampaignTileOwnership(25), new CampaignTileOwnership(26)],
                    StartingPosition: 20
                ),
                new CampaignBotSetup(
                    Name: EngineLocalizer.Get("campaign.chapters.5.opponents.1"),
                    TokenId: "siavash",
                    AiDifficulty: "normal",
                    StartingMoney: 1400,
                    OwnedTiles: [new CampaignTileOwnership(24)]
                )
            ]
        ),
        new CampaignChapterDef(
            Chapter: 6,
            Title: EngineLocalizer.Get("campaign.chapters.6.title"),
            Subtitle: EngineLocalizer.Get("campaign.chapters.6.subtitle"),
            ObjectiveTitle: EngineLocalizer.Get("campaign.chapters.6.objective"),
            Description: EngineLocalizer.Get("campaign.chapters.6.description"),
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
                    Name: EngineLocalizer.Get("campaign.chapters.6.opponents.0"),
                    TokenId: "gorz",
                    AiDifficulty: "master",
                    StartingMoney: 1750,
                    OwnedTiles: [new CampaignTileOwnership(31), new CampaignTileOwnership(32)],
                    StartingHaftKhan: 2
                ),
                new CampaignBotSetup(
                    Name: EngineLocalizer.Get("campaign.chapters.6.opponents.1"),
                    TokenId: "kaveh",
                    AiDifficulty: "normal",
                    StartingMoney: 1500,
                    OwnedTiles: [new CampaignTileOwnership(19)]
                ),
                new CampaignBotSetup(
                    Name: EngineLocalizer.Get("campaign.chapters.6.opponents.2"),
                    TokenId: "arash",
                    AiDifficulty: "normal",
                    StartingMoney: 1450,
                    OwnedTiles: [new CampaignTileOwnership(35)]
                )
            ]
        ),
        new CampaignChapterDef(
            Chapter: 7,
            Title: EngineLocalizer.Get("campaign.chapters.7.title"),
            Subtitle: EngineLocalizer.Get("campaign.chapters.7.subtitle"),
            ObjectiveTitle: EngineLocalizer.Get("campaign.chapters.7.objective"),
            Description: EngineLocalizer.Get("campaign.chapters.7.description"),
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
                    Name: EngineLocalizer.Get("campaign.chapters.7.opponents.0"),
                    TokenId: "taj",
                    AiDifficulty: "master",
                    StartingMoney: 1900,
                    OwnedTiles: [new CampaignTileOwnership(37, Level: 1), new CampaignTileOwnership(39, Level: 1)],
                    StartingPosition: 20,
                    StartingHaftKhan: 3,
                    StartingFarrahBadges: 1
                ),
                new CampaignBotSetup(
                    Name: EngineLocalizer.Get("campaign.chapters.7.opponents.1"),
                    TokenId: "jam",
                    AiDifficulty: "master",
                    StartingMoney: 1600,
                    OwnedTiles: [new CampaignTileOwnership(34)]
                ),
                new CampaignBotSetup(
                    Name: EngineLocalizer.Get("campaign.chapters.7.opponents.2"),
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
            throw new ArgumentOutOfRangeException(nameof(chapter), chapter, EngineLocalizer.Get("campaign.errors.chapter_range"));

        return Chapters[chapter - 1];
    }
}
