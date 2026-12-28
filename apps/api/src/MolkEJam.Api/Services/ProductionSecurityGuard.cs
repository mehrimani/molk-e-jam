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

        if (otpProvider is DevConsoleOtpProvider)
        {
            throw new InvalidOperationException(
                "Production startup blocked: DevConsoleOtpProvider cannot be used outside Development/Testing.");
        }

        if (oauthVerifier is DevOAuthTokenVerifier)
        {
            throw new InvalidOperationException(
                "Production startup blocked: DevOAuthTokenVerifier cannot be used outside Development/Testing.");
        }

        if (paymentGateway is DevPaymentGateway)
        {
            throw new InvalidOperationException(
                "Production startup blocked: DevPaymentGateway cannot be used outside Development/Testing.");
        }
    }
}
