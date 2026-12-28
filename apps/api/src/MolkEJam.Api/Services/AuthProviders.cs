namespace MolkEJam.Api.Services;

public interface IOtpProvider
{
    Task SendOtpAsync(string phoneNumber, string code, CancellationToken ct = default);
}

public sealed class DevConsoleOtpProvider(ILogger<DevConsoleOtpProvider> logger) : IOtpProvider
{
    public Task SendOtpAsync(string phoneNumber, string code, CancellationToken ct = default)
    {
        logger.LogInformation("[DEV OTP] Phone={PhoneNumber} Code={Code}", phoneNumber, code);
        return Task.CompletedTask;
    }
}

public sealed record OAuthVerifiedIdentity(string Provider, string Subject, string? Email, string? DisplayName);

public interface IOAuthTokenVerifier
{
    Task<OAuthVerifiedIdentity?> VerifyAsync(string provider, string idToken, CancellationToken ct = default);
}

public sealed class DevOAuthTokenVerifier : IOAuthTokenVerifier
{
    public Task<OAuthVerifiedIdentity?> VerifyAsync(string provider, string idToken, CancellationToken ct = default)
    {
        var normalizedProvider = provider?.Trim().ToLowerInvariant();
        if (normalizedProvider is not ("google" or "apple"))
            return Task.FromResult<OAuthVerifiedIdentity?>(null);

        if (string.IsNullOrWhiteSpace(idToken) || idToken.Trim().Length < 8)
            return Task.FromResult<OAuthVerifiedIdentity?>(null);

        // Deterministic subject from token payload for dev/testing; production swaps in Google/Apple JWKS verifier.
        var subject = AuthService.HashToken($"{normalizedProvider}:{idToken.Trim()}")[..32];
        return Task.FromResult<OAuthVerifiedIdentity?>(new OAuthVerifiedIdentity(normalizedProvider, subject, null, null));
    }
}
