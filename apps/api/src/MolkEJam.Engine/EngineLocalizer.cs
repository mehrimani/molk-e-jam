using System.Collections.Concurrent;
using System.Globalization;
using System.Reflection;
using System.Text.Json;

namespace MolkEJam.Engine;

/// <summary>
/// Centralized JSON-backed string localizer for the dependency-free game engine.
/// Loads embedded Resources/{culture}.json files with automatic fallback to "fa".
/// </summary>
public static class EngineLocalizer
{
    public const string DefaultCulture = "fa";

    private static readonly ConcurrentDictionary<string, IReadOnlyDictionary<string, string>> Cache =
        new(StringComparer.OrdinalIgnoreCase);

    public static string Get(string key, CultureInfo? culture = null)
    {
        var name = NormalizeCulture(culture);
        if (GetTable(name).TryGetValue(key, out var value))
            return value;

        if (!string.Equals(name, DefaultCulture, StringComparison.OrdinalIgnoreCase) &&
            GetTable(DefaultCulture).TryGetValue(key, out var fallback))
        {
            return fallback;
        }

        return key;
    }

    public static string Format(string key, params object?[] args) =>
        Format(key, null, args);

    public static string Format(string key, CultureInfo? culture, params object?[] args)
    {
        var template = Get(key, culture);
        return args.Length == 0
            ? template
            : string.Format(culture ?? CultureInfo.InvariantCulture, template, args);
    }

    public static IReadOnlyDictionary<string, string> GetAll(CultureInfo? culture = null)
    {
        var table = GetTable(NormalizeCulture(culture));
        return table.Count > 0 ? table : GetTable(DefaultCulture);
    }

    private static string NormalizeCulture(CultureInfo? culture)
    {
        var c = culture ?? CultureInfo.CurrentUICulture;
        var name = string.IsNullOrWhiteSpace(c.Name) ? DefaultCulture : c.TwoLetterISOLanguageName;
        return string.IsNullOrWhiteSpace(name) ? DefaultCulture : name;
    }

    private static IReadOnlyDictionary<string, string> GetTable(string culture) =>
        Cache.GetOrAdd(culture, LoadCultureTable);

    private static IReadOnlyDictionary<string, string> LoadCultureTable(string culture)
    {
        var assembly = typeof(EngineLocalizer).Assembly;
        var resourceName = $"MolkEJam.Engine.Resources.{culture}.json";
        using var stream = assembly.GetManifestResourceStream(resourceName);
        if (stream is null)
            return new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        using var doc = JsonDocument.Parse(stream);
        var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        FlattenJson(doc.RootElement, string.Empty, map);
        return map;
    }

    internal static void FlattenJson(JsonElement element, string prefix, IDictionary<string, string> target)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                foreach (var prop in element.EnumerateObject())
                {
                    var nextKey = string.IsNullOrEmpty(prefix) ? prop.Name : $"{prefix}.{prop.Name}";
                    FlattenJson(prop.Value, nextKey, target);
                }
                break;
            case JsonValueKind.Array:
                var i = 0;
                foreach (var item in element.EnumerateArray())
                {
                    FlattenJson(item, $"{prefix}.{i}", target);
                    i++;
                }
                break;
            case JsonValueKind.String:
                target[prefix] = element.GetString() ?? string.Empty;
                break;
            default:
                target[prefix] = element.ToString();
                break;
        }
    }
}
