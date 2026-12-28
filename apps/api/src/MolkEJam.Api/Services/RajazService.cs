using System.Collections.Concurrent;
using System.Text.Json;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;

public sealed record RajazCatalogResponse(
    IReadOnlyList<RajazEmojiDef> Emojis,
    IReadOnlyList<RajazVerseDef> Verses,
    IReadOnlyList<string> PinnedVerseIds,
    int MaxPins
);

public sealed record UpdateRajazPinsRequest(IReadOnlyList<string>? VerseIds);

public sealed record UpdateRajazPinsResponse(IReadOnlyList<string> PinnedVerseIds);

public enum RajazPinError
{
    None,
    UserNotFound,
    MaxPinsExceeded,
    UnknownVerseId,
    InvalidInput
}

public sealed record RajazPinResult(
    RajazPinError Error,
    string? ErrorCode,
    string? ErrorMessage,
    UpdateRajazPinsResponse? Response
);

public sealed record RajazBroadcastDto(
    string RoomCode,
    string SenderPlayerId,
    string SenderUserId,
    string SenderName,
    string SenderTokenId,
    string Kind,
    string ItemId,
    string DisplayText,
    string? Symbol,
    string? HeroFa,
    string? Situation,
    DateTime SentAtUtc
);

public sealed class RajazRateLimiter(TimeProvider timeProvider)
{
    public static readonly TimeSpan Cooldown = TimeSpan.FromSeconds(2);
    private readonly ConcurrentDictionary<string, DateTimeOffset> _lastSentByUser = new(StringComparer.Ordinal);
    private readonly object _gate = new();

    public bool TryAcquire(string userId, out TimeSpan retryAfter)
    {
        var now = timeProvider.GetUtcNow();
        lock (_gate)
        {
            if (_lastSentByUser.TryGetValue(userId, out var lastSent))
            {
                var elapsed = now - lastSent;
                if (elapsed < Cooldown)
                {
                    retryAfter = Cooldown - elapsed;
                    return false;
                }
            }

            _lastSentByUser[userId] = now;
            retryAfter = TimeSpan.Zero;
            return true;
        }
    }
}

public sealed class RajazService(AppDbContext db, TimeProvider timeProvider, RajazRateLimiter rateLimiter)
{
    public const int MaxPinnedVerses = 3;

    private static readonly Dictionary<string, RajazEmojiDef> EmojiById =
        GameDataLoader.Rajaz.Emojis.ToDictionary(e => e.Id, StringComparer.Ordinal);

    private static readonly Dictionary<string, RajazVerseDef> VerseById =
        GameDataLoader.Rajaz.Verses.ToDictionary(v => v.Id, StringComparer.Ordinal);

    public async Task<RajazCatalogResponse?> GetCatalogAsync(string userId, CancellationToken ct = default)
    {
        var profile = await db.PlayerProfiles.AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId, ct);

        if (profile is null)
            return null;

        var pinned = ParsePinnedIds(profile.PinnedRajazJson);
        return new RajazCatalogResponse(
            GameDataLoader.Rajaz.Emojis,
            GameDataLoader.Rajaz.Verses,
            pinned,
            MaxPinnedVerses
        );
    }

    public async Task<RajazPinResult> UpdatePinsAsync(string userId, IReadOnlyList<string>? verseIds, CancellationToken ct = default)
    {
        if (verseIds is null)
        {
            return new RajazPinResult(
                RajazPinError.InvalidInput,
                "invalid_input",
                "فهرست ابیات سنجاق‌شده نامعتبر است.",
                null);
        }

        if (verseIds.Count > MaxPinnedVerses)
        {
            return new RajazPinResult(
                RajazPinError.MaxPinsExceeded,
                "max_pins_exceeded",
                $"حداکثر {MaxPinnedVerses} بیت رجزخوانی قابل سنجاق کردن است.",
                null);
        }

        var normalized = new List<string>(verseIds.Count);
        var seen = new HashSet<string>(StringComparer.Ordinal);

        foreach (var rawId in verseIds)
        {
            var id = rawId?.Trim();
            if (string.IsNullOrWhiteSpace(id) || !VerseById.ContainsKey(id))
            {
                return new RajazPinResult(
                    RajazPinError.UnknownVerseId,
                    "unknown_rajaz_id",
                    "شناسهٔ بیت رجزخوانی معتبر نیست.",
                    null);
            }

            if (seen.Add(id))
            {
                normalized.Add(id);
            }
        }

        var profile = await db.PlayerProfiles.FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null)
        {
            return new RajazPinResult(
                RajazPinError.UserNotFound,
                "user_not_found",
                "پروفایل بازیکن پیدا نشد.",
                null);
        }

        profile.PinnedRajazJson = JsonSerializer.Serialize(normalized);
        profile.UpdatedAtUtc = timeProvider.GetUtcNow().UtcDateTime;
        await db.SaveChangesAsync(ct);

        return new RajazPinResult(
            RajazPinError.None,
            null,
            null,
            new UpdateRajazPinsResponse(normalized));
    }

    public RajazBroadcastDto CreateValidatedBroadcast(string roomCode, RoomMember sender, string kind, string itemId)
    {
        var normalizedKind = kind?.Trim().ToLowerInvariant();
        var normalizedItemId = itemId?.Trim();

        if (string.IsNullOrWhiteSpace(normalizedItemId))
            throw new HubException("شناسهٔ رجزخوانی نامعتبر است.");

        string displayText;
        string? symbol = null;
        string? heroFa = null;
        string? situation;

        if (normalizedKind == "emoji")
        {
            if (!EmojiById.TryGetValue(normalizedItemId, out var emoji))
                throw new HubException("ایموجی اساطیری انتخاب‌شده در کاتالوگ رسمی وجود ندارد.");

            displayText = emoji.NameFa;
            symbol = emoji.Symbol;
            situation = emoji.Situation;
        }
        else if (normalizedKind == "verse")
        {
            if (!VerseById.TryGetValue(normalizedItemId, out var verse))
                throw new HubException("بیت رجزخوانی انتخاب‌شده در کاتالوگ شاهنامه وجود ندارد.");

            displayText = verse.FullText;
            heroFa = verse.HeroFa;
            situation = verse.Situation;
        }
        else
        {
            throw new HubException("نوع رجزخوانی نامعتبر است؛ تنها ایموجی اساطیری یا بیت شاهنامه مجاز است.");
        }

        var rateKey = sender.UserId ?? sender.PlayerId;
        if (!rateLimiter.TryAcquire(rateKey, out _))
            throw new HubException("محدودیت ضداسپم فعال است؛ لطفاً ۲ ثانیه پیش از ارسال رجزخوانی بعدی صبر کنید.");

        return new RajazBroadcastDto(
            RoomCode: roomCode,
            SenderPlayerId: sender.PlayerId,
            SenderUserId: sender.UserId ?? string.Empty,
            SenderName: sender.Name,
            SenderTokenId: sender.TokenId,
            Kind: normalizedKind,
            ItemId: normalizedItemId,
            DisplayText: displayText,
            Symbol: symbol,
            HeroFa: heroFa,
            Situation: situation,
            SentAtUtc: timeProvider.GetUtcNow().UtcDateTime
        );
    }

    private static IReadOnlyList<string> ParsePinnedIds(string json)
    {
        if (string.IsNullOrWhiteSpace(json))
            return [];

        try
        {
            var parsed = JsonSerializer.Deserialize<List<string>>(json);
            if (parsed is null) return [];
            return parsed.Where(id => VerseById.ContainsKey(id)).Distinct(StringComparer.Ordinal).Take(MaxPinnedVerses).ToList();
        }
        catch
        {
            return [];
        }
    }
}
