using MolkEJam.Api.Localization;

namespace MolkEJam.Api.Data;

public sealed class UserEntity
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string? DeviceId { get; set; }
    public string AuthType { get; set; } = "guest";
    public string? PhoneNumber { get; set; }
    public string? OAuthProvider { get; set; }
    public string? OAuthSubject { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    public PlayerProfileEntity? Profile { get; set; }
    public WalletEntity? Wallet { get; set; }
}

public sealed class PlayerProfileEntity
{
    public string UserId { get; set; } = string.Empty;
    public string DisplayName { get; set; } = ApiText.Get("defaults.guest_display_name");
    public string PlayerTag { get; set; } = GeneratePlayerTag();
    public bool StartersLocked { get; set; }
    public string StarterHeroesJson { get; set; } = "[]";
    public string UnlockedHeroesJson { get; set; } = "[]";
    public int TreasuryGold { get; set; }
    public int FarrahGems { get; set; }
    public int FarrahXp { get; set; }
    public int Level { get; set; } = 1;
    public int Mmr { get; set; } = 1000;
    public int RankedMatchesPlayed { get; set; }
    public int RankedWins { get; set; }
    public int LeaverStrikes { get; set; }
    public DateTime? LastLeaverStrikeAtUtc { get; set; }
    public DateTime? QueueBanUntilUtc { get; set; }
    public string PinnedAchievementsJson { get; set; } = "[]";
    public string EquippedThemeId { get; set; } = "theme_lapis";
    public string EquippedDiceId { get; set; } = "dice_default_ivory";
    public string EquippedFrameId { get; set; } = "frame_default_gold";
    public string PinnedRelicIdsJson { get; set; } = "[]";
    public string PinnedRajazJson { get; set; } = "[]";
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    public UserEntity? User { get; set; }

    public static string GeneratePlayerTag()
    {
        const string chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        Span<char> code = stackalloc char[6];
        for (var i = 0; i < code.Length; i++)
        {
            code[i] = chars[Random.Shared.Next(chars.Length)];
        }
        return $"JAM-{new string(code)}";
    }
}

public sealed class RefreshTokenEntity
{
    public int Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string TokenHash { get; set; } = string.Empty;
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? RevokedAtUtc { get; set; }
    public string? ReplacedByTokenHash { get; set; }
}

public sealed class OtpChallengeEntity
{
    public int Id { get; set; }
    public string PhoneNumber { get; set; } = string.Empty;
    public string CodeHash { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAtUtc { get; set; }
    public bool Consumed { get; set; }
}

public sealed class NotificationEntity
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string UserId { get; set; } = string.Empty;
    public string Type { get; set; } = "system";
    public string Title { get; set; } = string.Empty;
    public string Body { get; set; } = string.Empty;
    public string? PayloadJson { get; set; }
    public bool IsRead { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ReadAtUtc { get; set; }
}

public sealed class DevicePushTokenEntity
{
    public long Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string Token { get; set; } = string.Empty;
    public string Platform { get; set; } = "android";
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public sealed class FriendshipEntity
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string RequesterUserId { get; set; } = string.Empty;
    public string AddresseeUserId { get; set; } = string.Empty;
    public string Status { get; set; } = "pending";
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}
