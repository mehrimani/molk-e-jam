using System.Net.Http.Json;
using System.Text.Json;
using MolkEJam.Api.Localization;

namespace MolkEJam.Api.Services;

public sealed class PaymentGatewayOptions
{
    public string ZarinpalMerchantId { get; set; } = string.Empty;
    public string ZarinpalBaseUrl { get; set; } = "https://api.zarinpal.com/pg/v4/payment";
    public string ZarinpalCallbackUrl { get; set; } = string.Empty;
    public string CafeBazaarApiUrl { get; set; } = "https://pardakht.cafebazaar.ir/devapi/v2/api/validate";
    public string CafeBazaarAccessToken { get; set; } = string.Empty;
    public string MyketApiUrl { get; set; } = "https://developer.myket.ir/api/applications";
    public string MyketAccessToken { get; set; } = string.Empty;
    public string GooglePlayPackageName { get; set; } = string.Empty;
    public string GooglePlayApiUrl { get; set; } = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications";
    public string GooglePlayAccessToken { get; set; } = string.Empty;
    public string AppleStoreKitVerifyUrl { get; set; } = "https://api.storekit.itunes.apple.com/inApps/v1/transactions";
    public string AppleBearerToken { get; set; } = string.Empty;
    public string AndroidPackageName { get; set; } = string.Empty;
    public int TimeoutSeconds { get; set; } = 10;
}

/// <summary>
/// Production server-to-server payment gateway routing across Zarinpal, CafeBazaar, Myket, Google Play, and Apple StoreKit.
/// Uses strict timeouts and never blindly retries non-idempotent initiate calls.
/// </summary>
public sealed class CompositePaymentGateway(
    HttpClient httpClient,
    PaymentGatewayOptions options,
    MolkEJamMetrics metrics,
    ILogger<CompositePaymentGateway> logger) : IPaymentGateway
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public async Task<PaymentGatewayInitiateResult> InitiateAsync(
        PaymentGatewayInitiateRequest request,
        CancellationToken ct = default)
    {
        var provider = PaymentProviders.Normalize(request.Provider);
        if (provider is null)
            return new PaymentGatewayInitiateResult(false, null, null, "unsupported_provider", ApiText.Get("payment.provider_unsupported"));

        if (provider == PaymentProviders.Zarinpal)
            return await InitiateZarinpalAsync(request, ct);

        // Mobile store gateways (CafeBazaar, Myket, Google Play, Apple StoreKit) initiate checkout natively on device.
        var checkoutToken = $"{provider}:{request.SkuId}:{Guid.NewGuid():N}";
        return new PaymentGatewayInitiateResult(true, checkoutToken, null);
    }

    public async Task<PaymentGatewayVerifyResult> VerifyReceiptAsync(
        PaymentGatewayVerifyRequest request,
        CancellationToken ct = default)
    {
        var provider = PaymentProviders.Normalize(request.Provider);
        if (provider is null)
            return Reject(request, "unsupported_provider");

        if (string.IsNullOrWhiteSpace(request.ExternalReceiptId) || string.IsNullOrWhiteSpace(request.ReceiptToken))
            return Reject(request, "payment_verification_failed");

        try
        {
            return provider switch
            {
                PaymentProviders.Zarinpal => await VerifyZarinpalAsync(request, ct),
                PaymentProviders.CafeBazaar => await VerifyCafeBazaarAsync(request, ct),
                PaymentProviders.Myket => await VerifyMyketAsync(request, ct),
                PaymentProviders.GooglePlay => await VerifyGooglePlayAsync(request, ct),
                PaymentProviders.AppleStoreKit => await VerifyAppleStoreKitAsync(request, ct),
                _ => Reject(request, "unsupported_provider")
            };
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            metrics.RecordIapFailure(provider);
            logger.LogError(ex, "Payment verification error for provider {Provider} sku {SkuId}.", provider, request.SkuId);
            return Reject(request, "payment_provider_unavailable");
        }
    }

    private async Task<PaymentGatewayInitiateResult> InitiateZarinpalAsync(
        PaymentGatewayInitiateRequest request,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(options.ZarinpalMerchantId) || string.IsNullOrWhiteSpace(options.ZarinpalCallbackUrl))
            return new PaymentGatewayInitiateResult(false, null, null, "provider_not_configured", ApiText.Get("payment.provider_unsupported"));

        using var cts = CreateTimeoutCts(ct);
        var endpoint = $"{options.ZarinpalBaseUrl.TrimEnd('/')}/request.json";
        using var response = await httpClient.PostAsJsonAsync(endpoint, new
        {
            merchant_id = options.ZarinpalMerchantId,
            amount = (long)Math.Round(request.Amount),
            currency = request.Currency,
            description = request.Description,
            callback_url = options.ZarinpalCallbackUrl
        }, cts.Token);

        if (!response.IsSuccessStatusCode)
        {
            metrics.RecordIapFailure(PaymentProviders.Zarinpal);
            return new PaymentGatewayInitiateResult(false, null, null, "payment_initiate_failed", ApiText.Get("payment.receipt_rejected"));
        }

        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync(cts.Token));
        if (!doc.RootElement.TryGetProperty("data", out var data) ||
            !data.TryGetProperty("authority", out var authorityProp) ||
            string.IsNullOrWhiteSpace(authorityProp.GetString()))
        {
            metrics.RecordIapFailure(PaymentProviders.Zarinpal);
            return new PaymentGatewayInitiateResult(false, null, null, "payment_initiate_failed", ApiText.Get("payment.receipt_rejected"));
        }

        var authority = authorityProp.GetString()!;
        return new PaymentGatewayInitiateResult(
            true,
            authority,
            $"https://www.zarinpal.com/pg/StartPay/{authority}");
    }

    private async Task<PaymentGatewayVerifyResult> VerifyZarinpalAsync(
        PaymentGatewayVerifyRequest request,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(options.ZarinpalMerchantId))
            return Reject(request, "provider_not_configured");

        using var cts = CreateTimeoutCts(ct);
        var endpoint = $"{options.ZarinpalBaseUrl.TrimEnd('/')}/verify.json";
        using var response = await httpClient.PostAsJsonAsync(endpoint, new
        {
            merchant_id = options.ZarinpalMerchantId,
            amount = (long)Math.Round(request.ExpectedAmount),
            authority = request.ReceiptToken
        }, cts.Token);

        if (!response.IsSuccessStatusCode)
            return RejectAndCount(request, "payment_verification_failed");

        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync(cts.Token));
        if (!doc.RootElement.TryGetProperty("data", out var data) ||
            !data.TryGetProperty("code", out var codeProp) ||
            codeProp.GetInt32() is not (100 or 101))
        {
            return RejectAndCount(request, "payment_verification_failed");
        }

        var refId = data.TryGetProperty("ref_id", out var refProp) ? refProp.ToString() : request.ExternalReceiptId;
        return new PaymentGatewayVerifyResult(
            Verified: true,
            ExternalReceiptId: refId,
            VerifiedSkuId: request.SkuId,
            Provider: PaymentProviders.Zarinpal,
            Currency: request.Currency,
            Amount: request.ExpectedAmount);
    }

    private async Task<PaymentGatewayVerifyResult> VerifyCafeBazaarAsync(
        PaymentGatewayVerifyRequest request,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(options.CafeBazaarAccessToken) || string.IsNullOrWhiteSpace(options.AndroidPackageName))
            return Reject(request, "provider_not_configured");

        using var cts = CreateTimeoutCts(ct);
        var url = $"{options.CafeBazaarApiUrl.TrimEnd('/')}/{options.AndroidPackageName}/inapp/{request.SkuId}/purchases/{request.ReceiptToken}/?access_token={Uri.EscapeDataString(options.CafeBazaarAccessToken)}";
        using var response = await httpClient.GetAsync(url, cts.Token);
        if (!response.IsSuccessStatusCode)
            return RejectAndCount(request, "payment_verification_failed");

        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync(cts.Token));
        var purchaseState = doc.RootElement.TryGetProperty("purchaseState", out var ps) ? ps.GetInt32() : -1;
        if (purchaseState != 0)
            return RejectAndCount(request, "payment_verification_failed");

        return Verified(request, PaymentProviders.CafeBazaar);
    }

    private async Task<PaymentGatewayVerifyResult> VerifyMyketAsync(
        PaymentGatewayVerifyRequest request,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(options.MyketAccessToken) || string.IsNullOrWhiteSpace(options.AndroidPackageName))
            return Reject(request, "provider_not_configured");

        using var cts = CreateTimeoutCts(ct);
        var url = $"{options.MyketApiUrl.TrimEnd('/')}/{options.AndroidPackageName}/purchases/products/{request.SkuId}/tokens/{request.ReceiptToken}";
        using var req = new HttpRequestMessage(HttpMethod.Get, url);
        req.Headers.TryAddWithoutValidation("X-Access-Token", options.MyketAccessToken);
        using var response = await httpClient.SendAsync(req, cts.Token);
        if (!response.IsSuccessStatusCode)
            return RejectAndCount(request, "payment_verification_failed");

        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync(cts.Token));
        var purchaseState = doc.RootElement.TryGetProperty("purchaseState", out var ps) ? ps.GetInt32() : -1;
        if (purchaseState != 0)
            return RejectAndCount(request, "payment_verification_failed");

        return Verified(request, PaymentProviders.Myket);
    }

    private async Task<PaymentGatewayVerifyResult> VerifyGooglePlayAsync(
        PaymentGatewayVerifyRequest request,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(options.GooglePlayAccessToken) || string.IsNullOrWhiteSpace(options.GooglePlayPackageName))
            return Reject(request, "provider_not_configured");

        using var cts = CreateTimeoutCts(ct);
        var url = $"{options.GooglePlayApiUrl.TrimEnd('/')}/{options.GooglePlayPackageName}/purchases/products/{request.SkuId}/tokens/{request.ReceiptToken}";
        using var req = new HttpRequestMessage(HttpMethod.Get, url);
        req.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", options.GooglePlayAccessToken);
        using var response = await httpClient.SendAsync(req, cts.Token);
        if (!response.IsSuccessStatusCode)
            return RejectAndCount(request, "payment_verification_failed");

        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync(cts.Token));
        var purchaseState = doc.RootElement.TryGetProperty("purchaseState", out var ps) ? ps.GetInt32() : -1;
        if (purchaseState != 0)
            return RejectAndCount(request, "payment_verification_failed");

        return Verified(request, PaymentProviders.GooglePlay);
    }

    private async Task<PaymentGatewayVerifyResult> VerifyAppleStoreKitAsync(
        PaymentGatewayVerifyRequest request,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(options.AppleBearerToken))
            return Reject(request, "provider_not_configured");

        using var cts = CreateTimeoutCts(ct);
        var url = $"{options.AppleStoreKitVerifyUrl.TrimEnd('/')}/{Uri.EscapeDataString(request.ReceiptToken)}";
        using var req = new HttpRequestMessage(HttpMethod.Get, url);
        req.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", options.AppleBearerToken);
        using var response = await httpClient.SendAsync(req, cts.Token);
        if (!response.IsSuccessStatusCode)
            return RejectAndCount(request, "payment_verification_failed");

        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync(cts.Token));
        var verifiedProduct = doc.RootElement.TryGetProperty("productId", out var pid) ? pid.GetString() : null;
        if (!string.IsNullOrWhiteSpace(verifiedProduct) && !string.Equals(verifiedProduct, request.SkuId, StringComparison.Ordinal))
            return RejectAndCount(request, "payment_sku_mismatch");

        return Verified(request, PaymentProviders.AppleStoreKit);
    }

    private CancellationTokenSource CreateTimeoutCts(CancellationToken ct)
    {
        var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        cts.CancelAfter(TimeSpan.FromSeconds(Math.Clamp(options.TimeoutSeconds, 2, 30)));
        return cts;
    }

    private static PaymentGatewayVerifyResult Verified(PaymentGatewayVerifyRequest request, string provider) =>
        new(
            Verified: true,
            ExternalReceiptId: request.ExternalReceiptId.Trim(),
            VerifiedSkuId: request.SkuId,
            Provider: provider,
            Currency: request.Currency,
            Amount: request.ExpectedAmount);

    private PaymentGatewayVerifyResult RejectAndCount(PaymentGatewayVerifyRequest request, string errorCode)
    {
        metrics.RecordIapFailure(request.Provider);
        return Reject(request, errorCode);
    }

    private static PaymentGatewayVerifyResult Reject(PaymentGatewayVerifyRequest request, string errorCode) =>
        new(
            Verified: false,
            ExternalReceiptId: request.ExternalReceiptId,
            VerifiedSkuId: null,
            Provider: request.Provider,
            Currency: request.Currency,
            Amount: 0,
            ErrorCode: errorCode,
            ErrorMessage: ApiText.Get("payment.receipt_rejected"));
}
