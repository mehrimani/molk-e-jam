using System.Text.Json;

namespace MolkEJam.Api.Services;

public static class JsonStringListHelper
{
    public static List<string> Deserialize(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        try
        {
            return JsonSerializer.Deserialize<List<string>>(json) ?? [];
        }
        catch
        {
            return [];
        }
    }

    public static string Serialize(IEnumerable<string> values) =>
        JsonSerializer.Serialize(values);
}
