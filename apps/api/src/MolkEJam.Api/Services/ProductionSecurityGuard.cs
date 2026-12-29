namespace MolkEJam.Api.Services;

public static class ProductionSecurityGuard
{
    public static bool IsDevOrTest(IHostEnvironment env) =>
        env.IsDevelopment() || env.IsEnvironment("Testing");

    public static void ValidateOrThrow(
        IHostEnvironment env,
        JwtOptions jwtOptions,
        IOtpProvider? otpProvider,
        IOAuthTokenVerifier? oauthVerifier,
        IPaymentGateway? paymentGateway)
    {
        if (IsDevOrTest(env))
            return;

        if (string.IsNullOrWhiteSpace(jwtOptions.SigningKey) ||
            string.Equals(jwtOptions.SigningKey, JwtOptions.DefaultDevSigningKey, StringComparison.Ordinal) ||
            jwtOptions.SigningKey.Length < 32)
        {
            throw new InvalidOperationException(
                "Production startup blocked: Jwt:SigningKey must be configured to a secret value of at least 32 characters (not the default development key).");
        }

        if (otpProvider is null or DevConsoleOtpProvider)
        {
            throw new InvalidOperationException(
                "Production startup blocked: a real IOtpProvider must be registered outside Development/Testing (cannot be null or DevConsoleOtpProvider).");
        }

        if (oauthVerifier is null or DevOAuthTokenVerifier)
        {
            throw new InvalidOperationException(
                "Production startup blocked: a real IOAuthTokenVerifier must be registered outside Development/Testing (cannot be null or DevOAuthTokenVerifier).");
        }

        if (paymentGateway is null or DevPaymentGateway)
        {
            throw new InvalidOperationException(
                "Production startup blocked: a real IPaymentGateway must be registered outside Development/Testing (cannot be null or DevPaymentGateway).");
        }
    }
}
