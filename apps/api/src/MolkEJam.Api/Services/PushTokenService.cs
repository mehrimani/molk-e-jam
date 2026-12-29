using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;

namespace MolkEJam.Api.Services;

public sealed record RegisterPushTokenRequest(string Token, string Platform);
public sealed record UnregisterPushTokenRequest(string Token);

public sealed record PushTokenResponse(
    bool Registered,
    string Token,
    string Platform,
    bool Active,
    DateTime UpdatedAtUtc
);

public sealed record PushTokenActionResult(
    bool Success,
    string? ErrorCode,
    string? ErrorMessage,
    PushTokenResponse? Response = null
);

public interface IPushTokenService
{
    Task<PushTokenActionResult> RegisterAsync(string userId, string token, string platform, CancellationToken ct = default);
    Task<bool> UnregisterAsync(string userId, string token, CancellationToken ct = default);
    Task<IReadOnlyList<DevicePushTokenEntity>> GetActiveTokensForUserAsync(string userId, CancellationToken ct = default);
}

public sealed class PushTokenService(AppDbContext db, TimeProvider timeProvider) : IPushTokenService
{
    public const int MaxTokenLength = 512;

    public static string? NormalizePlatform(string? platform)
    {
        if (string.IsNullOrWhiteSpace(platform)) return null;
        return platform.Trim().ToLowerInvariant() switch
        {
            "android" => "android",
            "ios" => "ios",
            "web" => "web",
            _ => null
        };
    }

    public async Task<PushTokenActionResult> RegisterAsync(
        string userId,
        string token,
        string platform,
        CancellationToken ct = default)
    {
        var normalizedToken = token?.Trim() ?? string.Empty;
        if (string.IsNullOrEmpty(normalizedToken) || normalizedToken.Length > MaxTokenLength)
        {
            return new PushTokenActionResult(false, "invalid_push_token", "Push token must be between 1 and 512 characters.");
        }

        var normalizedPlatform = NormalizePlatform(platform);
        if (normalizedPlatform is null)
        {
            return new PushTokenActionResult(false, "invalid_push_platform", "Platform must be one of: android, ios, web.");
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var existing = await db.DevicePushTokens.FirstOrDefaultAsync(t => t.Token == normalizedToken, ct);
        if (existing is null)
        {
            existing = new DevicePushTokenEntity
            {
                UserId = userId,
                Token = normalizedToken,
                Platform = normalizedPlatform,
                IsActive = true,
                CreatedAtUtc = now,
                UpdatedAtUtc = now
            };
            db.DevicePushTokens.Add(existing);
        }
        else
        {
            // Transfer ownership if a device signs into a different account and reactivate.
            existing.UserId = userId;
            existing.Platform = normalizedPlatform;
            existing.IsActive = true;
            existing.UpdatedAtUtc = now;
        }

        await db.SaveChangesAsync(ct);

        return new PushTokenActionResult(
            true,
            null,
            null,
            new PushTokenResponse(true, existing.Token, existing.Platform, existing.IsActive, existing.UpdatedAtUtc));
    }

    public async Task<bool> UnregisterAsync(string userId, string token, CancellationToken ct = default)
    {
        var normalizedToken = token?.Trim() ?? string.Empty;
        if (string.IsNullOrEmpty(normalizedToken))
            return false;

        var existing = await db.DevicePushTokens
            .FirstOrDefaultAsync(t => t.Token == normalizedToken && t.UserId == userId, ct);
        if (existing is null)
            return false;

        if (!existing.IsActive)
            return true;

        existing.IsActive = false;
        existing.UpdatedAtUtc = timeProvider.GetUtcNow().UtcDateTime;
        await db.SaveChangesAsync(ct);
        return true;
    }

    public async Task<IReadOnlyList<DevicePushTokenEntity>> GetActiveTokensForUserAsync(string userId, CancellationToken ct = default) =>
        await db.DevicePushTokens
            .AsNoTracking()
            .Where(t => t.UserId == userId && t.IsActive)
            .OrderByDescending(t => t.UpdatedAtUtc)
            .ToListAsync(ct);
}
