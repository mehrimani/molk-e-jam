using System.Text.Json;
using MolkEJam.Api.Localization;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;

public sealed record PlayerLoadoutDto(
    string EquippedThemeId,
    string EquippedDiceId,
    string EquippedFrameId,
    IReadOnlyList<string> PinnedRelicIds
);

public sealed record TreasuryItemDto(
    string Id,
    string NameFa,
    string Category,
    string CategoryFa,
    string Rarity,
    string DescriptionFa,
    string PreviewKey,
    string BadgeColor,
    bool IsDefault,
    string? ThemeVariant,
    bool Owned,
    bool Equipped,
    bool Pinned
);

public sealed record TreasuryOverviewDto(
    int TotalCount,
    int OwnedCount,
    PlayerLoadoutDto Loadout,
    IReadOnlyList<string> OwnedCosmeticIds,
    IReadOnlyList<TreasuryItemDto> Items
);

public sealed record UpdateLoadoutRequest(
    string? EquippedThemeId = null,
    string? EquippedDiceId = null,
    string? EquippedFrameId = null,
    IReadOnlyList<string>? PinnedRelicIds = null
);

public sealed record GrantCosmeticRequest(
    string CosmeticId,
    string? Source = null
);

public enum TreasuryActionError
{
    None,
    UserNotFound,
    NotFound,
    InvalidInput,
    NotOwned
}

public sealed record TreasuryActionResult<T>(
    TreasuryActionError Error,
    string? Code,
    string? ErrorMessage,
    T? Data
);

public sealed record GrantCosmeticResult(
    bool Success,
    bool AlreadyOwned,
    string? ErrorCode,
    string? ErrorMessage,
    TreasuryItemDefinition? Item
);

public interface ITreasuryService
{
    Task<TreasuryOverviewDto?> GetTreasuryAsync(string userId, CancellationToken ct = default);
    Task<TreasuryActionResult<TreasuryOverviewDto>> UpdateLoadoutAsync(string userId, UpdateLoadoutRequest request, CancellationToken ct = default);
    Task<GrantCosmeticResult> GrantCosmeticAsync(string userId, string cosmeticId, string source = "grant", CancellationToken ct = default);
    Task<PlayerCosmeticLoadout> GetPublicCosmeticsAsync(string? userId, string tokenId, CancellationToken ct = default);
}

public sealed class TreasuryService(AppDbContext db, TimeProvider timeProvider) : ITreasuryService
{
    public async Task<TreasuryOverviewDto?> GetTreasuryAsync(string userId, CancellationToken ct = default)
    {
        var profile = await db.PlayerProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null) return null;

        var ownedDbIds = await db.PlayerOwnedCosmetics
            .AsNoTracking()
            .Where(c => c.UserId == userId)
            .Select(c => c.CosmeticId)
            .ToListAsync(ct);

        var ownedSet = new HashSet<string>(TreasuryCatalog.DefaultOwnedIds, StringComparer.Ordinal);
        foreach (var id in ownedDbIds)
        {
            if (TreasuryCatalog.ById.ContainsKey(id))
            {
                ownedSet.Add(id);
            }
        }

        var equippedTheme = ResolveOwnedOrDefault(profile.EquippedThemeId, TreasuryCategories.BoardTheme, TreasuryDefaults.ThemeId, ownedSet);
        var equippedDice = ResolveOwnedOrDefault(profile.EquippedDiceId, TreasuryCategories.DiceSkin, TreasuryDefaults.DiceId, ownedSet);
        var equippedFrame = ResolveOwnedOrDefault(profile.EquippedFrameId, TreasuryCategories.AvatarFrame, TreasuryDefaults.FrameId, ownedSet);

        var pinnedRelics = JsonStringListHelper.Deserialize(profile.PinnedRelicIdsJson)
            .Where(id => ownedSet.Contains(id) && TreasuryCatalog.Find(id)?.Category == TreasuryCategories.RelicCrest)
            .Distinct(StringComparer.Ordinal)
            .Take(TreasuryDefaults.MaxPinnedRelics)
            .ToList();

        var pinnedSet = pinnedRelics.ToHashSet(StringComparer.Ordinal);
        var loadout = new PlayerLoadoutDto(equippedTheme, equippedDice, equippedFrame, pinnedRelics);

        var items = TreasuryCatalog.All.Select(item =>
        {
            var isOwned = ownedSet.Contains(item.Id);
            var isEquipped =
                string.Equals(item.Id, equippedTheme, StringComparison.Ordinal) ||
                string.Equals(item.Id, equippedDice, StringComparison.Ordinal) ||
                string.Equals(item.Id, equippedFrame, StringComparison.Ordinal);
            var isPinned = pinnedSet.Contains(item.Id);

            return new TreasuryItemDto(
                item.Id,
                item.NameFa,
                item.Category,
                item.CategoryFa,
                item.Rarity,
                item.DescriptionFa,
                item.PreviewKey,
                item.BadgeColor,
                item.IsDefault,
                item.ThemeVariant,
                isOwned,
                isEquipped,
                isPinned
            );
        }).ToList();

        var ownedOrdered = items.Where(i => i.Owned).Select(i => i.Id).ToList();
        return new TreasuryOverviewDto(
            TotalCount: TreasuryCatalog.All.Count,
            OwnedCount: ownedOrdered.Count,
            Loadout: loadout,
            OwnedCosmeticIds: ownedOrdered,
            Items: items
        );
    }

    public async Task<TreasuryActionResult<TreasuryOverviewDto>> UpdateLoadoutAsync(
        string userId,
        UpdateLoadoutRequest request,
        CancellationToken ct = default)
    {
        var profile = await db.PlayerProfiles.FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null)
        {
            return new(TreasuryActionError.UserNotFound, "user_not_found", ApiText.Get("treasury.profile_not_found"), null);
        }

        var ownedDbIds = await db.PlayerOwnedCosmetics
            .AsNoTracking()
            .Where(c => c.UserId == userId)
            .Select(c => c.CosmeticId)
            .ToListAsync(ct);

        var ownedSet = new HashSet<string>(TreasuryCatalog.DefaultOwnedIds, StringComparer.Ordinal);
        foreach (var id in ownedDbIds)
        {
            ownedSet.Add(id);
        }

        if (!string.IsNullOrWhiteSpace(request.EquippedThemeId))
        {
            var err = ValidateSlotSelection(request.EquippedThemeId, TreasuryCategories.BoardTheme, ownedSet);
            if (err is not null) return err;
            profile.EquippedThemeId = request.EquippedThemeId.Trim();
        }

        if (!string.IsNullOrWhiteSpace(request.EquippedDiceId))
        {
            var err = ValidateSlotSelection(request.EquippedDiceId, TreasuryCategories.DiceSkin, ownedSet);
            if (err is not null) return err;
            profile.EquippedDiceId = request.EquippedDiceId.Trim();
        }

        if (!string.IsNullOrWhiteSpace(request.EquippedFrameId))
        {
            var err = ValidateSlotSelection(request.EquippedFrameId, TreasuryCategories.AvatarFrame, ownedSet);
            if (err is not null) return err;
            profile.EquippedFrameId = request.EquippedFrameId.Trim();
        }

        if (request.PinnedRelicIds is not null)
        {
            var distinct = request.PinnedRelicIds
                .Where(id => !string.IsNullOrWhiteSpace(id))
                .Select(id => id.Trim())
                .Distinct(StringComparer.Ordinal)
                .ToList();

            if (distinct.Count > TreasuryDefaults.MaxPinnedRelics)
            {
                return new(
                    TreasuryActionError.InvalidInput,
                    "too_many_pinned_relics",
                    ApiText.Format("treasury.pin_limit_exceeded", TreasuryDefaults.MaxPinnedRelics),
                    null);
            }

            foreach (var relicId in distinct)
            {
                var err = ValidateSlotSelection(relicId, TreasuryCategories.RelicCrest, ownedSet);
                if (err is not null) return err;
            }

            profile.PinnedRelicIdsJson = JsonSerializer.Serialize(distinct);
        }

        profile.UpdatedAtUtc = timeProvider.GetUtcNow().UtcDateTime;
        await db.SaveChangesAsync(ct);

        var updated = await GetTreasuryAsync(userId, ct);
        return new(TreasuryActionError.None, null, null, updated);
    }

    public async Task<GrantCosmeticResult> GrantCosmeticAsync(
        string userId,
        string cosmeticId,
        string source = "grant",
        CancellationToken ct = default)
    {
        var item = TreasuryCatalog.Find(cosmeticId);
        if (item is null)
        {
            return new(false, false, "cosmetic_not_found", ApiText.Get("treasury.cosmetic_not_found"), null);
        }

        var userExists = await db.Users.AsNoTracking().AnyAsync(u => u.Id == userId, ct);
        if (!userExists)
        {
            return new(false, false, "user_not_found", ApiText.Get("treasury.user_not_found"), null);
        }

        if (item.IsDefault)
        {
            return new(true, AlreadyOwned: true, null, null, item);
        }

        var alreadyOwned = await db.PlayerOwnedCosmetics
            .AnyAsync(c => c.UserId == userId && c.CosmeticId == item.Id, ct);

        if (alreadyOwned)
        {
            return new(true, AlreadyOwned: true, null, null, item);
        }

        db.PlayerOwnedCosmetics.Add(new PlayerOwnedCosmeticEntity
        {
            UserId = userId,
            CosmeticId = item.Id,
            Category = item.Category,
            Rarity = item.Rarity,
            AcquiredAtUtc = timeProvider.GetUtcNow().UtcDateTime,
            Source = string.IsNullOrWhiteSpace(source) ? "grant" : source.Trim()
        });
        await db.SaveChangesAsync(ct);

        return new(true, AlreadyOwned: false, null, null, item);
    }

    public async Task<PlayerCosmeticLoadout> GetPublicCosmeticsAsync(string? userId, string tokenId, CancellationToken ct = default)
    {
        var fallback = new PlayerCosmeticLoadout
        {
            DiceSkinId = TreasuryDefaults.DiceId,
            FrameId = TreasuryDefaults.FrameId,
            TokenMotif = string.IsNullOrWhiteSpace(tokenId) ? "gorz" : tokenId
        };

        if (string.IsNullOrWhiteSpace(userId))
            return fallback;

        var profile = await db.PlayerProfiles
            .AsNoTracking()
            .Where(p => p.UserId == userId)
            .Select(p => new { p.EquippedDiceId, p.EquippedFrameId })
            .FirstOrDefaultAsync(ct);

        if (profile is null)
            return fallback;

        // Strictly exclude EquippedThemeId: UI environment theme is personal per player
        return new PlayerCosmeticLoadout
        {
            DiceSkinId = string.IsNullOrWhiteSpace(profile.EquippedDiceId) ? TreasuryDefaults.DiceId : profile.EquippedDiceId,
            FrameId = string.IsNullOrWhiteSpace(profile.EquippedFrameId) ? TreasuryDefaults.FrameId : profile.EquippedFrameId,
            TokenMotif = string.IsNullOrWhiteSpace(tokenId) ? "gorz" : tokenId
        };
    }

    private static TreasuryActionResult<TreasuryOverviewDto>? ValidateSlotSelection(
        string cosmeticId,
        string expectedCategory,
        HashSet<string> ownedSet)
    {
        var item = TreasuryCatalog.Find(cosmeticId);
        if (item is null)
        {
            return new(TreasuryActionError.NotFound, "cosmetic_not_found", ApiText.Get("treasury.cosmetic_not_found"), null);
        }

        if (!string.Equals(item.Category, expectedCategory, StringComparison.Ordinal))
        {
            return new(TreasuryActionError.InvalidInput, "invalid_cosmetic_category", ApiText.Get("treasury.invalid_category"), null);
        }

        if (!ownedSet.Contains(item.Id))
        {
            return new(TreasuryActionError.NotOwned, "cosmetic_not_owned", ApiText.Get("treasury.not_owned"), null);
        }

        return null;
    }

    private static string ResolveOwnedOrDefault(string? configuredId, string expectedCategory, string fallbackId, HashSet<string> ownedSet)
    {
        if (!string.IsNullOrWhiteSpace(configuredId) &&
            ownedSet.Contains(configuredId) &&
            TreasuryCatalog.Find(configuredId)?.Category == expectedCategory)
        {
            return configuredId;
        }
        return fallbackId;
    }

}
