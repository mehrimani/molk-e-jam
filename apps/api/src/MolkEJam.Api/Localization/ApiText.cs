using System.Globalization;

namespace MolkEJam.Api.Localization;

/// <summary>
/// Convenience accessor over the centralized JsonLocalizationStore for static catalogs,
/// entity default values, and static helper methods. Always reads from Resources/{culture}.json.
/// </summary>
public static class ApiText
{
    public static string Get(string key, CultureInfo? culture = null) =>
        JsonLocalizationStore.Default.Get(key, culture);

    public static string Format(string key, params object?[] args) =>
        JsonLocalizationStore.Default.Format(key, null, args);
}
