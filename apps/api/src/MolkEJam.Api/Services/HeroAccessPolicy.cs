using MolkEJam.Api.Data;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;

public sealed record HeroAccessResult(
    bool Allowed,
    string TokenId,
    bool IsGuestHero,
    string? ErrorMessage
);

public static class HeroAccessPolicy
{
    public const string HeroNotOwnedMessageFa =
        "این پهلوان در حساب شما آزاد نشده است؛ لطفاً یکی از پهلوانان خود را انتخاب کنید یا آن را در چارسو آزاد کنید.";

    public static HeroAccessResult Resolve(
        PlayerProfileEntity? profile,
        string? requestedTokenId,
        IReadOnlySet<string>? takenTokens = null,
        bool allowGuestFallback = false)
    {
        var canonicalRequested = !string.IsNullOrWhiteSpace(requestedTokenId)
            ? GameDataLoader.Tokens.FirstOrDefault(t =>
                string.Equals(t.Id, requestedTokenId.Trim(), StringComparison.OrdinalIgnoreCase))?.Id
            : null;

        bool IsTaken(string id) => takenTokens is not null && takenTokens.Contains(id);

        if (profile is not null && profile.StartersLocked)
        {
            var owned = AuthService.DeserializeStringList(profile.UnlockedHeroesJson)
                .Where(id => GameDataLoader.Tokens.Any(t => string.Equals(t.Id, id, StringComparison.OrdinalIgnoreCase)))
                .Select(id => GameDataLoader.Tokens.First(t => string.Equals(t.Id, id, StringComparison.OrdinalIgnoreCase)).Id)
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();

            var ownedSet = owned.ToHashSet(StringComparer.OrdinalIgnoreCase);
            var availableOwned = owned.Where(id => !IsTaken(id)).ToList();

            if (canonicalRequested is not null)
            {
                if (ownedSet.Contains(canonicalRequested))
                {
                    if (!IsTaken(canonicalRequested))
                        return new HeroAccessResult(true, canonicalRequested, false, null);

                    if (availableOwned.Count > 0)
                        return new HeroAccessResult(true, availableOwned[0], false, null);
                }
                else if (!allowGuestFallback)
                {
                    return new HeroAccessResult(false, string.Empty, false, HeroNotOwnedMessageFa);
                }
            }

            if (availableOwned.Count > 0)
                return new HeroAccessResult(true, availableOwned[0], false, null);

            if (allowGuestFallback)
            {
                var guestChoice = canonicalRequested is not null && !IsTaken(canonicalRequested)
                    ? canonicalRequested
                    : GameDataLoader.Tokens.First(t => !IsTaken(t.Id)).Id;
                return new HeroAccessResult(true, guestChoice, true, null);
            }

            return new HeroAccessResult(false, string.Empty, false, HeroNotOwnedMessageFa);
        }

        // Starters not locked yet (or guest without locked starters)
        if (canonicalRequested is not null && !IsTaken(canonicalRequested))
            return new HeroAccessResult(true, canonicalRequested, false, null);

        var fallback = GameDataLoader.Tokens.FirstOrDefault(t => !IsTaken(t.Id))?.Id ?? GameDataLoader.Tokens[0].Id;
        return new HeroAccessResult(true, fallback, false, null);
    }
}
