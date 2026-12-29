using System.Text.RegularExpressions;
using Microsoft.Extensions.Localization;
using MolkEJam.Api.Localization;
using MolkEJam.Api.Services;
using MolkEJam.Engine;

namespace MolkEJam.Api.Tests;

public class LocalizationTests
{
    [Fact]
    public void EngineLocalizer_LoadsDefaultPersianResources()
    {
        var all = EngineLocalizer.GetAll();
        Assert.NotEmpty(all);
        Assert.NotEqual("engine.defaults.human_name", EngineLocalizer.Get("engine.defaults.human_name"));
        Assert.NotEqual("campaign.chapters.1.title", EngineLocalizer.Get("campaign.chapters.1.title"));
    }

    [Fact]
    public void JsonStringLocalizer_ResolvesApiKeysThroughMicrosoftAbstractions()
    {
        IStringLocalizerFactory factory = new JsonStringLocalizerFactory(JsonLocalizationStore.Default);
        var localizer = factory.Create(typeof(LocalizationTests));

        var guest = localizer["defaults.guest_display_name"];
        Assert.False(guest.ResourceNotFound);
        Assert.False(string.IsNullOrWhiteSpace(guest.Value));

        var locked = localizer["campaign.chapter_locked", 3, 2];
        Assert.False(locked.ResourceNotFound);
        Assert.Contains("3", locked.Value);
        Assert.Contains("2", locked.Value);
    }

    [Fact]
    public void Catalogs_LoadLocalizedStringsWithZeroUnresolvedKeys()
    {
        Assert.Equal(81, TreasuryCatalog.All.Count);
        Assert.All(TreasuryCatalog.All, item =>
        {
            Assert.False(item.NameFa.StartsWith("catalog."));
            Assert.False(item.CategoryFa.StartsWith("catalog."));
            Assert.False(item.DescriptionFa.StartsWith("catalog."));
        });

        Assert.Equal(15, QuestsAndAchievementsCatalog.DailyQuests.Count);
        Assert.All(QuestsAndAchievementsCatalog.DailyQuests, q =>
        {
            Assert.False(q.TitleFa.StartsWith("catalog."));
            Assert.False(q.DescriptionFa.StartsWith("catalog."));
        });

        Assert.Equal(140, QuestsAndAchievementsCatalog.Achievements.Count);
        Assert.All(QuestsAndAchievementsCatalog.Achievements, a =>
        {
            Assert.False(a.TitleFa.StartsWith("catalog."));
            Assert.False(a.DescriptionFa.StartsWith("catalog."));
            Assert.False(a.CategoryFa.StartsWith("catalog."));
        });
    }

    [Fact]
    public void BackendSourceFiles_ContainZeroInlinePersianCharacters()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !Directory.Exists(Path.Combine(dir.FullName, "apps", "api", "src")))
        {
            dir = dir.Parent;
        }
        Assert.NotNull(dir);

        var srcRoot = Path.Combine(dir!.FullName, "apps", "api", "src");
        var persianRegex = new Regex(@"[\u0600-\u06FF]");
        var offenders = new List<string>();

        foreach (var file in Directory.EnumerateFiles(srcRoot, "*.cs", SearchOption.AllDirectories))
        {
            if (file.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}") ||
                file.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}"))
            {
                continue;
            }

            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                if (persianRegex.IsMatch(lines[i]))
                {
                    offenders.Add($"{Path.GetRelativePath(srcRoot, file)}:{i + 1}: {lines[i].Trim()}");
                }
            }
        }

        Assert.Empty(offenders);
    }
}
