namespace MolkEJam.Api.Data;

public sealed class WalletEntity
{
    public string UserId { get; set; } = string.Empty;
    public int TreasuryGold { get; set; }
    public int FarrahGems { get; set; }
    public long RowVersion { get; set; } = 1;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    public UserEntity? User { get; set; }
}

public sealed class WalletTransactionEntity
{
    public long Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string Currency { get; set; } = string.Empty;
    public string Direction { get; set; } = string.Empty;
    public int Amount { get; set; }
    public int SignedDelta { get; set; }
    public int BalanceAfter { get; set; }
    public string IdempotencyKey { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public string? ReferenceId { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public sealed class PlayerOwnedCosmeticEntity
{
    public long Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string CosmeticId { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Rarity { get; set; } = "common";
    public DateTime AcquiredAtUtc { get; set; } = DateTime.UtcNow;
    public string Source { get; set; } = "royal_chest";
}

public sealed class PaymentReceiptEntity
{
    public long Id { get; set; }
    public string ExternalReceiptId { get; set; } = string.Empty;
    public string UserId { get; set; } = string.Empty;
    public string Provider { get; set; } = string.Empty;
    public string SkuId { get; set; } = string.Empty;
    public string SkuType { get; set; } = string.Empty;
    public string Currency { get; set; } = "IRR";
    public decimal Amount { get; set; }
    public string Status { get; set; } = "verified";
    public string FulfillmentJson { get; set; } = "{}";
    public DateTime VerifiedAtUtc { get; set; } = DateTime.UtcNow;
}
