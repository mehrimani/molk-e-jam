using Microsoft.Extensions.Localization;

namespace MolkEJam.Api.Localization;

public sealed class JsonStringLocalizerFactory(JsonLocalizationStore store) : IStringLocalizerFactory
{
    public IStringLocalizer Create(Type resourceSource) =>
        new JsonStringLocalizer(store);

    public IStringLocalizer Create(string baseName, string location) =>
        new JsonStringLocalizer(store);
}
