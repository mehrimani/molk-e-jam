using System.Collections.Concurrent;
using System.IdentityModel.Tokens.Jwt;
using System.Net.Http.Json;
using System.Security.Claims;
using Microsoft.IdentityModel.Tokens;

namespace MolkEJam.Api.Services;

public sealed class SmsOtpOptions
{
    public string EndpointUrl { get; set; } = string.Empty;
    public string ApiKey { get; set; } = string.Empty;
    public string? Sender { get; set; }
    public string? Template { get; set; }
    public int TimeoutSeconds { get; set; } = 5;
}

public sealed class HttpSmsOtpProvider(
    HttpClient httpClient,
    SmsOtpOptions options,
    MolkEJamMetrics metrics,
    ILogger<HttpSmsOtpProvider> logger) : IOtpProvider
{
    public static string MaskPhoneNumber(string phone)
    {
        if (string.IsNullOrWhiteSpace(phone)) return "***";
        var trimmed = phone.Trim();
        if (trimmed.Length <= 4) return new string('*', trimmed.Length);
        return $"{trimmed[..2]}***{trimmed[^2..]}";
    }

    public async Task SendOtpAsync(string phoneNumber, string code, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(options.EndpointUrl) || string.IsNullOrWhiteSpace(options.ApiKey))
        {
            throw new InvalidOperationException("SMS OTP provider is not configured.");
        }

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeoutCts.CancelAfter(TimeSpan.FromSeconds(Math.Clamp(options.TimeoutSeconds, 1, 15)));

        using var request = new HttpRequestMessage(HttpMethod.Post, options.EndpointUrl);
        request.Headers.TryAddWithoutValidation("X-API-KEY", options.ApiKey);
        request.Content = JsonContent.Create(new
        {
            receptor = phoneNumber,
            token = code,
            template = options.Template,
            sender = options.Sender
        });

        try
        {
            using var response = await httpClient.SendAsync(request, timeoutCts.Token);
            if (!response.IsSuccessStatusCode)
            {
                metrics.RecordOtpFailure();
                logger.LogError(
                    "SMS OTP delivery failed with status {StatusCode} for {MaskedPhone}.",
                    (int)response.StatusCode,
                    MaskPhoneNumber(phoneNumber));
                throw new InvalidOperationException($"SMS provider returned HTTP {(int)response.StatusCode}.");
            }
            logger.LogInformation("SMS OTP dispatched for {MaskedPhone}.", MaskPhoneNumber(phoneNumber));
        }
        catch (OperationCanceledException ex) when (!ct.IsCancellationRequested)
        {
            metrics.RecordOtpFailure();
            logger.LogError(ex, "SMS OTP delivery timed out for {MaskedPhone}.", MaskPhoneNumber(phoneNumber));
            throw new TimeoutException("SMS provider request timed out.", ex);
        }
    }
}

public sealed class OAuthVerifierOptions
{
    public string GoogleJwksUrl { get; set; } = "https://www.googleapis.com/oauth2/v3/certs";
    public string[] GoogleClientIds { get; set; } = [];
    public string AppleJwksUrl { get; set; } = "https://appleid.apple.com/auth/keys";
    public string[] AppleClientIds { get; set; } = [];
    public int JwksCacheMinutes { get; set; } = 60;
}

public sealed class JwksOAuthTokenVerifier(
    HttpClient httpClient,
    OAuthVerifierOptions options,
    TimeProvider timeProvider,
    ILogger<JwksOAuthTokenVerifier> logger) : IOAuthTokenVerifier
{
    private sealed record CachedJwks(JsonWebKeySet KeySet, DateTimeOffset ExpiresAtUtc);
    private readonly ConcurrentDictionary<string, CachedJwks> _jwksCache = new(StringComparer.OrdinalIgnoreCase);
    private readonly JwtSecurityTokenHandler _tokenHandler = new();

    public async Task<OAuthVerifiedIdentity?> VerifyAsync(string provider, string idToken, CancellationToken ct = default)
    {
        var normalized = provider?.Trim().ToLowerInvariant();
        if (normalized is not ("google" or "apple") || string.IsNullOrWhiteSpace(idToken))
            return null;

        var (jwksUrl, validIssuers, validAudiences) = normalized == "google"
            ? (options.GoogleJwksUrl, new[] { "https://accounts.google.com", "accounts.google.com" }, options.GoogleClientIds)
            : (options.AppleJwksUrl, new[] { "https://appleid.apple.com" }, options.AppleClientIds);

        if (validAudiences.Length == 0 || string.IsNullOrWhiteSpace(jwksUrl))
        {
            logger.LogWarning("OAuth verifier for {Provider} has no configured audiences or JWKS URL.", normalized);
            return null;
        }

        try
        {
            var jwks = await GetJwksAsync(normalized, jwksUrl, ct);
            var validationParams = new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidIssuers = validIssuers,
                ValidateAudience = true,
                ValidAudiences = validAudiences,
                ValidateIssuerSigningKey = true,
                IssuerSigningKeys = jwks.GetSigningKeys(),
                ValidateLifetime = true,
                ClockSkew = TimeSpan.FromSeconds(60)
            };

            var principal = _tokenHandler.ValidateToken(idToken.Trim(), validationParams, out _);
            var subject = principal.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? principal.FindFirstValue(ClaimTypes.NameIdentifier);
            if (string.IsNullOrWhiteSpace(subject))
                return null;

            var email = principal.FindFirstValue(JwtRegisteredClaimNames.Email) ?? principal.FindFirstValue(ClaimTypes.Email);
            var name = principal.FindFirstValue("name");
            return new OAuthVerifiedIdentity(normalized, subject, email, name);
        }
        catch (Exception ex) when (ex is SecurityTokenException or ArgumentException or HttpRequestException or TaskCanceledException)
        {
            logger.LogWarning(ex, "OAuth token verification failed for provider {Provider}.", normalized);
            return null;
        }
    }

    private async Task<JsonWebKeySet> GetJwksAsync(string provider, string url, CancellationToken ct)
    {
        var now = timeProvider.GetUtcNow();
        if (_jwksCache.TryGetValue(provider, out var cached) && cached.ExpiresAtUtc > now)
            return cached.KeySet;

        var raw = await httpClient.GetStringAsync(url, ct);
        var keySet = new JsonWebKeySet(raw);
        _jwksCache[provider] = new CachedJwks(keySet, now.AddMinutes(Math.Clamp(options.JwksCacheMinutes, 5, 1440)));
        return keySet;
    }
}
