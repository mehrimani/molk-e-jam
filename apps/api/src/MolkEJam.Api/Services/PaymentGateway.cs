using MolkEJam.Api.Localization;

namespace MolkEJam.Api.Services;

public static class PaymentProviders
{
    public const string Zarinpal = "zarinpal";
    public const string CafeBazaar = "cafebazaar";
    public const string Myket = "myket";
    public const string GooglePlay = "google_play";
    public const string AppleStoreKit = "apple_storekit";

    public static readonly IReadOnlyList<string> All =
    [
        Zarinpal,
        CafeBazaar,
        Myket,
        GooglePlay,
        AppleStoreKit
    ];

    public static string? Normalize(string? provider)
    {
        if (string.IsNullOrWhiteSpace(provider)) return null;
        return provider.Trim().ToLowerInvariant() switch
        {
            Zarinpal => Zarinpal,
            CafeBazaar => CafeBazaar,
            Myket => Myket,
            GooglePlay => GooglePlay,
            AppleStoreKit => AppleStoreKit,
            _ => null
        };
    }
}

public static class PaymentCurrencies
{
    public const string Irr = "IRR";
    public const string Usd = "USD";

    public static string? Normalize(string? currency)
    {
        if (string.IsNullOrWhiteSpace(currency)) return null;
        return currency.Trim().ToUpperInvariant() switch
        {
            Irr => Irr,
            Usd => Usd,
            _ => null
        };
    }
}

public sealed record PaymentGatewayInitiateRequest(
    string UserId,
    string Provider,
    string SkuId,
    string Currency,
    decimal Amount,
    string Description
);

public sealed record PaymentGatewayInitiateResult(
    bool Success,
    string? CheckoutToken,
    string? CheckoutUrl,
    string? ErrorCode = null,
    string? ErrorMessage = null
);

public sealed record PaymentGatewayVerifyRequest(
    string UserId,
    string Provider,
    string SkuId,
    string ExternalReceiptId,
    string ReceiptToken,
    string Currency,
    decimal ExpectedAmount
);

public sealed record PaymentGatewayVerifyResult(
    bool Verified,
    string? ExternalReceiptId,
    string? VerifiedSkuId,
    string? Provider,
    string? Currency,
    decimal Amount,
    string? ErrorCode = null,
    string? ErrorMessage = null
);

public interface IPaymentGateway
{
    Task<PaymentGatewayInitiateResult> InitiateAsync(PaymentGatewayInitiateRequest request, CancellationToken ct = default);
    Task<PaymentGatewayVerifyResult> VerifyReceiptAsync(PaymentGatewayVerifyRequest request, CancellationToken ct = default);
}

public sealed class DevPaymentGateway : IPaymentGateway
{
    public Task<PaymentGatewayInitiateResult> InitiateAsync(PaymentGatewayInitiateRequest request, CancellationToken ct = default)
    {
        var token = $"dev-checkout-{request.Provider}-{Guid.NewGuid():N}";
        var url = $"https://sandbox.molkejam.local/pay/{request.Provider}/{token}";
        return Task.FromResult(new PaymentGatewayInitiateResult(
            Success: true,
            CheckoutToken: token,
            CheckoutUrl: url));
    }

    public Task<PaymentGatewayVerifyResult> VerifyReceiptAsync(PaymentGatewayVerifyRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.ExternalReceiptId) ||
            string.IsNullOrWhiteSpace(request.ReceiptToken) ||
            request.ReceiptToken.StartsWith("invalid", StringComparison.OrdinalIgnoreCase))
        {
            return Task.FromResult(new PaymentGatewayVerifyResult(
                Verified: false,
                ExternalReceiptId: request.ExternalReceiptId,
                VerifiedSkuId: null,
                Provider: request.Provider,
                Currency: request.Currency,
                Amount: 0,
                ErrorCode: "payment_verification_failed",
                ErrorMessage: ApiText.Get("payment.receipt_rejected")));
        }

        return Task.FromResult(new PaymentGatewayVerifyResult(
            Verified: true,
            ExternalReceiptId: request.ExternalReceiptId.Trim(),
            VerifiedSkuId: request.SkuId,
            Provider: request.Provider,
            Currency: request.Currency,
            Amount: request.ExpectedAmount));
    }
}
