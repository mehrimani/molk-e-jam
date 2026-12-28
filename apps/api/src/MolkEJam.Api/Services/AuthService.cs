using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using MolkEJam.Api.Data;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;

public sealed class JwtOptions
{
    public const string DefaultDevSigningKey = "MolkEJam-Dev-SigningKey-ChangeInProduction-2026-Shahnameh!";

    public string Issuer { get; set; } = "MolkEJam.Api";
    public string Audience { get; set; } = "MolkEJam.Clients";
    public string SigningKey { get; set; } = DefaultDevSigningKey;
    public int AccessTokenMinutes { get; set; } = 15;
    public int RefreshTokenDays { get; set; } = 30;
}

public sealed record GuestLoginRequest(string DeviceId, string? DisplayName = null);
public sealed record RefreshTokenRequest(string RefreshToken);
public sealed record SelectStarterHeroesRequest(IReadOnlyList<string> HeroIds);
public sealed record OtpRequestDto(string PhoneNumber);
public sealed record OtpVerifyDto(string PhoneNumber, string Code);
public sealed record LinkOAuthRequest(string Provider, string IdToken);

public enum AuthUpgradeError
{
    None,
    InvalidInput,
    NotFound,
    Conflict,
    RateLimited
}

public sealed record AuthUpgradeResult(
    AuthUpgradeError Error,
    string? ErrorMessage,
    AuthTokenResponse? Auth
);

public enum StarterSelectionError
{
    None,
    NotFound,
    AlreadyLocked,
    InvalidSelection
}

public sealed record StarterSelectionResult(
    StarterSelectionError Error,
    string? ErrorMessage,
    PlayerProfileResponse? Profile
);

public sealed record AuthTokenResponse(
    string UserId,
    string AuthType,
    bool IsGuest,
    string DisplayName,
    bool StartersLocked,
    string AccessToken,
    DateTime AccessExpiresAtUtc,
    string RefreshToken,
    DateTime RefreshExpiresAtUtc
);

public sealed record PlayerProfileResponse(
    string UserId,
    string AuthType,
    bool IsGuest,
    string? PhoneNumber,
    [property: JsonPropertyName("oauthProvider")] string? OAuthProvider,
    string DisplayName,
    string PlayerTag,
    bool StartersLocked,
    IReadOnlyList<string> StarterHeroIds,
    IReadOnlyList<string> UnlockedHeroIds,
    int TreasuryGold,
    int FarrahGems,
    int FarrahXp,
    int Level,
    int Mmr,
    IReadOnlyList<string> PinnedAchievementIds
);

public sealed class AuthService(
    AppDbContext db,
    JwtOptions jwtOptions,
    TimeProvider timeProvider,
    IOtpProvider otpProvider,
    IOAuthTokenVerifier oauthVerifier,
    IRateLimitStore rateLimitStore)
{
    public async Task<AuthTokenResponse> GuestLoginAsync(GuestLoginRequest request, CancellationToken ct = default)
    {
        var deviceId = request.DeviceId?.Trim();
        if (string.IsNullOrWhiteSpace(deviceId) || deviceId.Length > 128)
            throw new ArgumentException("شناسهٔ دستگاه نامعتبر است.", nameof(request));

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var user = await db.Users
            .Include(u => u.Profile)
            .FirstOrDefaultAsync(u => u.DeviceId == deviceId, ct);

        if (user is null)
        {
            var displayName = string.IsNullOrWhiteSpace(request.DisplayName)
                ? $"پهلوانِ {deviceId[..Math.Min(6, deviceId.Length)]}"
                : request.DisplayName.Trim();

            user = new UserEntity
            {
                Id = Guid.NewGuid().ToString("N"),
                DeviceId = deviceId,
                AuthType = "guest",
                CreatedAtUtc = now,
                UpdatedAtUtc = now,
                Profile = new PlayerProfileEntity
                {
                    DisplayName = displayName,
                    StartersLocked = false,
                    StarterHeroesJson = "[]",
                    UnlockedHeroesJson = "[]",
                    TreasuryGold = 0,
                    FarrahGems = 0,
                    FarrahXp = 0,
                    Level = 1,
                    Mmr = 1000,
                    UpdatedAtUtc = now
                },
                Wallet = new WalletEntity
                {
                    TreasuryGold = 0,
                    FarrahGems = 0,
                    RowVersion = 1,
                    UpdatedAtUtc = now
                }
            };
            user.Profile.UserId = user.Id;
            user.Wallet.UserId = user.Id;
            db.Users.Add(user);
            await db.SaveChangesAsync(ct);
        }
        else if (user.Profile is null)
        {
            user.Profile = new PlayerProfileEntity
            {
                UserId = user.Id,
                DisplayName = string.IsNullOrWhiteSpace(request.DisplayName) ? "پهلوانِ مهمان" : request.DisplayName.Trim(),
                UpdatedAtUtc = now
            };
            await db.SaveChangesAsync(ct);
        }

        return await IssueTokensAsync(user, ct);
    }

    public async Task<AuthTokenResponse?> RefreshAsync(string rawRefreshToken, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(rawRefreshToken))
            return null;

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var hash = HashToken(rawRefreshToken);

        var stored = await db.RefreshTokens.FirstOrDefaultAsync(rt => rt.TokenHash == hash, ct);
        if (stored is null || stored.RevokedAtUtc.HasValue || stored.ExpiresAtUtc <= now)
            return null;

        var user = await db.Users
            .Include(u => u.Profile)
            .FirstOrDefaultAsync(u => u.Id == stored.UserId, ct);
        if (user is null)
            return null;

        var (newRawRefresh, newHash, refreshExp) = CreateRefreshTokenMaterial(now);
        stored.RevokedAtUtc = now;
        stored.ReplacedByTokenHash = newHash;

        db.RefreshTokens.Add(new RefreshTokenEntity
        {
            UserId = user.Id,
            TokenHash = newHash,
            CreatedAtUtc = now,
            ExpiresAtUtc = refreshExp
        });
        await db.SaveChangesAsync(ct);

        var (accessToken, accessExp) = GenerateJwt(user, now);
        return BuildAuthResponse(user, accessToken, accessExp, newRawRefresh, refreshExp);
    }

    public async Task<PlayerProfileResponse?> GetProfileAsync(string userId, CancellationToken ct = default)
    {
        var user = await db.Users
            .AsNoTracking()
            .Include(u => u.Profile)
            .FirstOrDefaultAsync(u => u.Id == userId, ct);

        return user is null || user.Profile is null ? null : MapProfile(user, user.Profile);
    }

    public async Task<StarterSelectionResult> SelectStarterHeroesAsync(
        string userId,
        IReadOnlyList<string>? heroIds,
        CancellationToken ct = default)
    {
        var user = await db.Users
            .Include(u => u.Profile)
            .FirstOrDefaultAsync(u => u.Id == userId, ct);

        if (user is null || user.Profile is null)
            return new StarterSelectionResult(StarterSelectionError.NotFound, "پروفایل بازیکن پیدا نشد.", null);

        if (user.Profile.StartersLocked)
            return new StarterSelectionResult(StarterSelectionError.AlreadyLocked, "۴ پهلوان آغازین پیش‌تر به‌صورت دائمی قفل شده‌اند.", null);

        if (heroIds is null || heroIds.Count != 4)
            return new StarterSelectionResult(StarterSelectionError.InvalidSelection, "باید دقیقاً ۴ پهلوان آغازین انتخاب کنید.", null);

        var normalized = heroIds.Select(h => h?.Trim().ToLowerInvariant() ?? string.Empty).ToList();
        if (normalized.Distinct().Count() != 4)
            return new StarterSelectionResult(StarterSelectionError.InvalidSelection, "پهلوانان انتخابی باید یکتا باشند.", null);

        var validTokenIds = GameDataLoader.Tokens.Select(t => t.Id).ToHashSet(StringComparer.OrdinalIgnoreCase);
        if (normalized.Any(id => !validTokenIds.Contains(id)))
            return new StarterSelectionResult(StarterSelectionError.InvalidSelection, "شناسهٔ یکی از پهلوانان نامعتبر است.", null);

        var existingUnlocked = DeserializeStringList(user.Profile.UnlockedHeroesJson);
        foreach (var id in normalized)
        {
            if (!existingUnlocked.Contains(id, StringComparer.OrdinalIgnoreCase))
                existingUnlocked.Add(id);
        }

        user.Profile.StarterHeroesJson = JsonSerializer.Serialize(normalized);
        user.Profile.UnlockedHeroesJson = JsonSerializer.Serialize(existingUnlocked);
        user.Profile.StartersLocked = true;
        user.Profile.UpdatedAtUtc = timeProvider.GetUtcNow().UtcDateTime;

        await db.SaveChangesAsync(ct);

        return new StarterSelectionResult(StarterSelectionError.None, null, MapProfile(user, user.Profile));
    }

    public async Task<(bool Ok, string? Error, bool RateLimited)> RequestOtpAsync(string phoneNumber, CancellationToken ct = default)
    {
        var normalized = NormalizePhone(phoneNumber);
        if (normalized is null)
            return (false, "شماره موبایل نامعتبر است.", false);

        var rateDecision = await rateLimitStore.TryAcquireAsync($"otp:req:{normalized}", limit: 3, window: TimeSpan.FromMinutes(1), ct);
        if (!rateDecision.Allowed)
            return (false, "تعداد درخواست‌های کد تأیید بیش از حد مجاز است؛ لطفاً کمی صبر کنید.", true);

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var code = RandomNumberGenerator.GetInt32(100000, 1000000).ToString();

        db.OtpChallenges.Add(new OtpChallengeEntity
        {
            PhoneNumber = normalized,
            CodeHash = HashToken($"{normalized}:{code}"),
            CreatedAtUtc = now,
            ExpiresAtUtc = now.AddMinutes(5),
            Consumed = false
        });
        await db.SaveChangesAsync(ct);

        await otpProvider.SendOtpAsync(normalized, code, ct);
        return (true, null, false);
    }

    public async Task<AuthUpgradeResult> VerifyOtpAsync(
        string? authenticatedUserId,
        string phoneNumber,
        string code,
        CancellationToken ct = default)
    {
        var normalized = NormalizePhone(phoneNumber);
        if (normalized is null || string.IsNullOrWhiteSpace(code))
            return new AuthUpgradeResult(AuthUpgradeError.InvalidInput, "شماره موبایل یا کد تأیید نامعتبر است.", null);

        var rateDecision = await rateLimitStore.TryAcquireAsync($"otp:verify:{normalized}", limit: 5, window: TimeSpan.FromMinutes(5), ct);
        if (!rateDecision.Allowed)
            return new AuthUpgradeResult(AuthUpgradeError.RateLimited, "تعداد تلاش‌های بررسی کد تأیید بیش از حد مجاز است؛ لطفاً چند دقیقه صبر کنید.", null);

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var expectedHash = HashToken($"{normalized}:{code.Trim()}");

        var challenge = await db.OtpChallenges
            .Where(o => o.PhoneNumber == normalized && !o.Consumed && o.ExpiresAtUtc > now)
            .OrderByDescending(o => o.Id)
            .FirstOrDefaultAsync(ct);

        if (challenge is null || !string.Equals(challenge.CodeHash, expectedHash, StringComparison.Ordinal))
            return new AuthUpgradeResult(AuthUpgradeError.InvalidInput, "کد تأیید نادرست یا منقضی شده است.", null);

        var existingPhoneOwner = await db.Users
            .Include(u => u.Profile)
            .FirstOrDefaultAsync(u => u.PhoneNumber == normalized, ct);

        UserEntity targetUser;
        if (!string.IsNullOrWhiteSpace(authenticatedUserId))
        {
            if (existingPhoneOwner is not null && existingPhoneOwner.Id != authenticatedUserId)
                return new AuthUpgradeResult(AuthUpgradeError.Conflict, "این شماره موبایل پیش‌تر به اکانت دیگری متصل شده است.", null);

            var currentUser = await db.Users
                .Include(u => u.Profile)
                .FirstOrDefaultAsync(u => u.Id == authenticatedUserId, ct);

            if (currentUser is null)
                return new AuthUpgradeResult(AuthUpgradeError.NotFound, "کاربر پیدا نشد.", null);

            currentUser.PhoneNumber = normalized;
            currentUser.AuthType = "otp";
            currentUser.UpdatedAtUtc = now;
            targetUser = currentUser;
        }
        else if (existingPhoneOwner is not null)
        {
            targetUser = existingPhoneOwner;
        }
        else
        {
            targetUser = new UserEntity
            {
                Id = Guid.NewGuid().ToString("N"),
                AuthType = "otp",
                PhoneNumber = normalized,
                CreatedAtUtc = now,
                UpdatedAtUtc = now,
                Profile = new PlayerProfileEntity
                {
                    DisplayName = $"پهلوانِ {normalized[^4..]}",
                    UpdatedAtUtc = now
                },
                Wallet = new WalletEntity
                {
                    TreasuryGold = 0,
                    FarrahGems = 0,
                    RowVersion = 1,
                    UpdatedAtUtc = now
                }
            };
            targetUser.Profile.UserId = targetUser.Id;
            targetUser.Wallet.UserId = targetUser.Id;
            db.Users.Add(targetUser);
        }

        challenge.Consumed = true;
        await db.SaveChangesAsync(ct);

        var auth = await IssueTokensAsync(targetUser, ct);
        return new AuthUpgradeResult(AuthUpgradeError.None, null, auth);
    }

    public async Task<AuthUpgradeResult> LinkOAuthAsync(
        string authenticatedUserId,
        LinkOAuthRequest request,
        CancellationToken ct = default)
    {
        var verified = await oauthVerifier.VerifyAsync(request.Provider, request.IdToken, ct);
        if (verified is null)
            return new AuthUpgradeResult(AuthUpgradeError.InvalidInput, "توکن یا ارائه‌دهندهٔ OAuth نامعتبر است.", null);

        var existingOwner = await db.Users
            .FirstOrDefaultAsync(u => u.OAuthProvider == verified.Provider && u.OAuthSubject == verified.Subject, ct);

        if (existingOwner is not null && existingOwner.Id != authenticatedUserId)
            return new AuthUpgradeResult(AuthUpgradeError.Conflict, "این حساب پیش‌تر به بازیکن دیگری متصل شده است.", null);

        var user = await db.Users
            .Include(u => u.Profile)
            .FirstOrDefaultAsync(u => u.Id == authenticatedUserId, ct);

        if (user is null)
            return new AuthUpgradeResult(AuthUpgradeError.NotFound, "کاربر پیدا نشد.", null);

        user.OAuthProvider = verified.Provider;
        user.OAuthSubject = verified.Subject;
        user.AuthType = verified.Provider;
        user.UpdatedAtUtc = timeProvider.GetUtcNow().UtcDateTime;
        await db.SaveChangesAsync(ct);

        var auth = await IssueTokensAsync(user, ct);
        return new AuthUpgradeResult(AuthUpgradeError.None, null, auth);
    }

    private static string? NormalizePhone(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var trimmed = raw.Trim().Replace(" ", "").Replace("-", "");
        if (trimmed.Length < 10 || trimmed.Length > 16) return null;
        return trimmed;
    }

    public async Task<AuthTokenResponse> IssueTokensAsync(UserEntity user, CancellationToken ct = default)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var (rawRefresh, hash, refreshExp) = CreateRefreshTokenMaterial(now);

        db.RefreshTokens.Add(new RefreshTokenEntity
        {
            UserId = user.Id,
            TokenHash = hash,
            CreatedAtUtc = now,
            ExpiresAtUtc = refreshExp
        });
        await db.SaveChangesAsync(ct);

        var (accessToken, accessExp) = GenerateJwt(user, now);
        return BuildAuthResponse(user, accessToken, accessExp, rawRefresh, refreshExp);
    }

    public static PlayerProfileResponse MapProfile(UserEntity user, PlayerProfileEntity profile) => new(
        UserId: user.Id,
        AuthType: user.AuthType,
        IsGuest: user.AuthType == "guest",
        PhoneNumber: user.PhoneNumber,
        OAuthProvider: user.OAuthProvider,
        DisplayName: profile.DisplayName,
        PlayerTag: profile.PlayerTag,
        StartersLocked: profile.StartersLocked,
        StarterHeroIds: DeserializeStringList(profile.StarterHeroesJson),
        UnlockedHeroIds: DeserializeStringList(profile.UnlockedHeroesJson),
        TreasuryGold: profile.TreasuryGold,
        FarrahGems: profile.FarrahGems,
        FarrahXp: profile.FarrahXp,
        Level: profile.Level,
        Mmr: profile.Mmr,
        PinnedAchievementIds: DeserializeStringList(profile.PinnedAchievementsJson)
    );

    public static List<string> DeserializeStringList(string? json)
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

    public static string HashToken(string raw)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(raw));
        return Convert.ToHexString(bytes);
    }

    private (string RawToken, string Hash, DateTime ExpiresAtUtc) CreateRefreshTokenMaterial(DateTime now)
    {
        var rawBytes = RandomNumberGenerator.GetBytes(48);
        var raw = Convert.ToBase64String(rawBytes);
        return (raw, HashToken(raw), now.AddDays(jwtOptions.RefreshTokenDays));
    }

    private (string AccessToken, DateTime ExpiresAtUtc) GenerateJwt(UserEntity user, DateTime now)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtOptions.SigningKey));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var expires = now.AddMinutes(jwtOptions.AccessTokenMinutes);

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id),
            new(ClaimTypes.NameIdentifier, user.Id),
            new("auth_type", user.AuthType),
            new("display_name", user.Profile?.DisplayName ?? "پهلوانِ مهمان")
        };

        var token = new JwtSecurityToken(
            issuer: jwtOptions.Issuer,
            audience: jwtOptions.Audience,
            claims: claims,
            notBefore: now,
            expires: expires,
            signingCredentials: creds
        );

        return (new JwtSecurityTokenHandler().WriteToken(token), expires);
    }

    private static AuthTokenResponse BuildAuthResponse(
        UserEntity user,
        string accessToken,
        DateTime accessExp,
        string refreshToken,
        DateTime refreshExp) => new(
            UserId: user.Id,
            AuthType: user.AuthType,
            IsGuest: user.AuthType == "guest",
            DisplayName: user.Profile?.DisplayName ?? "پهلوانِ مهمان",
            StartersLocked: user.Profile?.StartersLocked ?? false,
            AccessToken: accessToken,
            AccessExpiresAtUtc: accessExp,
            RefreshToken: refreshToken,
            RefreshExpiresAtUtc: refreshExp
        );
}
