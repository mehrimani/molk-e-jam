using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;
using Microsoft.Extensions.Localization;

namespace MolkEJam.Api.Localization;

/// <summary>
/// Thread-safe loader for embedded Resources/{culture}.json files.
/// Uses dot-separated flattened keys with automatic fallback to DefaultCulture ("fa").
/// </summary>
public sealed class JsonLocalizationStore
{
    public const string DefaultCulture = "fa";

    private readonly ConcurrentDictionary<string, IReadOnlyDictionary<string, string>> _cache =
        new(StringComparer.OrdinalIgnoreCase);

    public static JsonLocalizationStore Default { get; } = new();

    public string? Find(string key, CultureInfo? culture = null)
    {
        var name = NormalizeCulture(culture);
        if (GetTable(name).TryGetValue(key, out var value))
            return value;

        if (!string.Equals(name, DefaultCulture, StringComparison.OrdinalIgnoreCase) &&
            GetTable(DefaultCulture).TryGetValue(key, out var fallback))
        {
            return fallback;
        }

        return null;
    }

    public string Get(string key, CultureInfo? culture = null) =>
        Find(key, culture) ?? key;

    public string Format(string key, CultureInfo? culture = null, params object?[] args)
    {
        var template = Get(key, culture);
        return args.Length == 0
            ? template
            : string.Format(culture ?? CultureInfo.InvariantCulture, template, args);
    }

    public IReadOnlyDictionary<string, string> GetAll(CultureInfo? culture = null)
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

    private IReadOnlyDictionary<string, string> GetTable(string culture) =>
        _cache.GetOrAdd(culture, LoadCultureTable);

    private static IReadOnlyDictionary<string, string> LoadCultureTable(string culture)
    {
        var assembly = typeof(JsonLocalizationStore).Assembly;
        var resourceName = $"MolkEJam.Api.Resources.{culture}.json";
        using var stream = assembly.GetManifestResourceStream(resourceName);
        if (stream is null)
            return new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        using var doc = JsonDocument.Parse(stream);
        var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        FlattenJson(doc.RootElement, string.Empty, map);
        return map;
    }

    private static void FlattenJson(JsonElement element, string prefix, IDictionary<string, string> target)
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

public sealed class JsonStringLocalizer(JsonLocalizationStore store, string? keyPrefix = null) : IStringLocalizer
{
    public LocalizedString this[string name]
    {
        get
        {
            var fullKey = ResolveKey(name);
            var value = store.Find(fullKey) ?? (keyPrefix is not null ? store.Find(name) : null);
            return new LocalizedString(name, value ?? name, resourceNotFound: value is null);
        }
    }

    public LocalizedString this[string name, params object[] arguments]
    {
        get
        {
            var fullKey = ResolveKey(name);
            var template = store.Find(fullKey) ?? (keyPrefix is not null ? store.Find(name) : null);
            var formatted = template is null
                ? name
                : string.Format(CultureInfo.CurrentUICulture, template, arguments);
            return new LocalizedString(name, formatted, resourceNotFound: template is null);
        }
    }

    public IEnumerable<LocalizedString> GetAllStrings(bool includeParentCultures) =>
        store.GetAll().Select(kv => new LocalizedString(kv.Key, kv.Value, resourceNotFound: false));

    private string ResolveKey(string name) =>
        string.IsNullOrEmpty(keyPrefix) ? name : $"{keyPrefix}.{name}";
}
