using System.Text.Json;
using System.Text.Json.Serialization;

namespace MolkEJam.Engine;

public sealed record TileDef(
    [property: JsonPropertyName("id")] int Id,
    [property: JsonPropertyName("type")] string Type,
    [property: JsonPropertyName("group")] string? Group,
    [property: JsonPropertyName("name")] string Name,
    [property: JsonPropertyName("price")] int? Price,
    [property: JsonPropertyName("buildCost")] int? BuildCost,
    [property: JsonPropertyName("rents")] int[]? Rents,
    [property: JsonPropertyName("mortgage")] int? Mortgage,
    [property: JsonPropertyName("amount")] int? Amount,
    [property: JsonPropertyName("isMazandaran")] bool? IsMazandaran,
    [property: JsonPropertyName("lore")] string Lore
);

public sealed record HeroBaseStatsDef(
    [property: JsonPropertyName("zoorBazoo")] int ZoorBazoo,
    [property: JsonPropertyName("takht")] int Takht,
    [property: JsonPropertyName("kherad")] int Kherad,
    [property: JsonPropertyName("paydari")] int Paydari,
    [property: JsonPropertyName("farrah")] int Farrah
);

public sealed record TokenDef(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("name")] string Name,
    [property: JsonPropertyName("symbol")] string Symbol,
    [property: JsonPropertyName("color")] string Color,
    [property: JsonPropertyName("myth")] string Myth,
    [property: JsonPropertyName("powerName")] string PowerName,
    [property: JsonPropertyName("powerDesc")] string PowerDesc,
    [property: JsonPropertyName("triggerType")] string TriggerType,
    [property: JsonPropertyName("secondaryColor")] string? SecondaryColor = null,
    [property: JsonPropertyName("heroId")] string? HeroId = null,
    [property: JsonPropertyName("heroName")] string? HeroName = null,
    [property: JsonPropertyName("heroTitle")] string? HeroTitle = null,
    [property: JsonPropertyName("heroAssetKey")] string? HeroAssetKey = null,
    [property: JsonPropertyName("motifName")] string? MotifName = null,
    [property: JsonPropertyName("heroStory")] string? HeroStory = null,
    [property: JsonPropertyName("whyThisToken")] string? WhyThisToken = null,
    [property: JsonPropertyName("baseStats")] HeroBaseStatsDef? BaseStats = null
);

public sealed record CardDef(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("title")] string Title,
    [property: JsonPropertyName("text")] string Text,
    [property: JsonPropertyName("action")] string Action,
    [property: JsonPropertyName("target")] int? Target,
    [property: JsonPropertyName("collectGo")] bool? CollectGo,
    [property: JsonPropertyName("rentMult")] int? RentMult,
    [property: JsonPropertyName("diceMult")] int? DiceMult,
    [property: JsonPropertyName("amount")] int? Amount,
    [property: JsonPropertyName("steps")] int? Steps,
    [property: JsonPropertyName("perHouse")] int? PerHouse,
    [property: JsonPropertyName("perHotel")] int? PerHotel
);

public sealed record CardBundle(
    [property: JsonPropertyName("chance")] List<CardDef> Chance,
    [property: JsonPropertyName("chest")] List<CardDef> Chest
);

public sealed record RajazEmojiDef(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("nameFa")] string NameFa,
    [property: JsonPropertyName("symbol")] string Symbol,
    [property: JsonPropertyName("motifFa")] string MotifFa,
    [property: JsonPropertyName("situation")] string Situation,
    [property: JsonPropertyName("accentColor")] string AccentColor
);

public sealed record RajazVerseDef(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("firstHemistich")] string FirstHemistich,
    [property: JsonPropertyName("secondHemistich")] string SecondHemistich,
    [property: JsonPropertyName("fullText")] string FullText,
    [property: JsonPropertyName("heroFa")] string HeroFa,
    [property: JsonPropertyName("situation")] string Situation,
    [property: JsonPropertyName("situationFa")] string SituationFa,
    [property: JsonPropertyName("tags")] List<string> Tags
);

public sealed record RajazDataset(
    [property: JsonPropertyName("emojis")] List<RajazEmojiDef> Emojis,
    [property: JsonPropertyName("verses")] List<RajazVerseDef> Verses
);

public static class GameDataLoader
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    private static string ResolveDataPath(string fileName)
    {
        var baseDir = Path.Combine(AppContext.BaseDirectory, "GameData", fileName);
        if (File.Exists(baseDir)) return baseDir;

        var fallback = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "..", "..", "packages", "game-data", "data", fileName));
        if (File.Exists(fallback)) return fallback;

        throw new FileNotFoundException($"Could not locate shared game-data file: {fileName}", baseDir);
    }

    public static IReadOnlyList<TileDef> Tiles { get; } =
        JsonSerializer.Deserialize<List<TileDef>>(File.ReadAllText(ResolveDataPath("tiles.json")), JsonOptions)
        ?? throw new InvalidOperationException("Failed to load tiles.json");

    public static IReadOnlyList<TokenDef> Tokens { get; } =
        JsonSerializer.Deserialize<List<TokenDef>>(File.ReadAllText(ResolveDataPath("tokens.json")), JsonOptions)
        ?? throw new InvalidOperationException("Failed to load tokens.json");

    public static CardBundle Cards { get; } =
        JsonSerializer.Deserialize<CardBundle>(File.ReadAllText(ResolveDataPath("cards.json")), JsonOptions)
        ?? throw new InvalidOperationException("Failed to load cards.json");

    public static RajazDataset Rajaz { get; } =
        JsonSerializer.Deserialize<RajazDataset>(File.ReadAllText(ResolveDataPath("rajaz-khani.json")), JsonOptions)
        ?? throw new InvalidOperationException("Failed to load rajaz-khani.json");
}
