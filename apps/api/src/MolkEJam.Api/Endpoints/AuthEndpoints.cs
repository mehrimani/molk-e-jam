using System.Security.Claims;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Endpoints;

public static class AuthEndpoints
{
    public static IEndpointRouteBuilder MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/auth/guest", async (GuestLoginRequest req, AuthService auth, CancellationToken ct) =>
        {
            try
            {
                return Results.Ok(await auth.GuestLoginAsync(req, ct));
            }
            catch (ArgumentException ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }
        });

        app.MapPost("/api/auth/refresh", async (RefreshTokenRequest req, AuthService auth, CancellationToken ct) =>
        {
            var result = await auth.RefreshAsync(req.RefreshToken, ct);
            return result is null ? Results.Unauthorized() : Results.Ok(result);
        });

        app.MapPost("/api/auth/otp/request", async (OtpRequestDto req, AuthService auth, CancellationToken ct) =>
        {
            var (ok, error, rateLimited) = await auth.RequestOtpAsync(req.PhoneNumber, ct);
            if (rateLimited) return Results.Json(new { error }, statusCode: StatusCodes.Status429TooManyRequests);
            return ok ? Results.Ok(new { sent = true }) : Results.BadRequest(new { error });
        });

        app.MapPost("/api/auth/otp/verify", async (OtpVerifyDto req, ClaimsPrincipal user, AuthService auth, CancellationToken ct) =>
        {
            var result = await auth.VerifyOtpAsync(user.GetUserId(), req.PhoneNumber, req.Code, ct);
            return result.Error switch
            {
                AuthUpgradeError.None => Results.Ok(result.Auth),
                AuthUpgradeError.RateLimited => Results.Json(new { error = result.ErrorMessage }, statusCode: StatusCodes.Status429TooManyRequests),
                AuthUpgradeError.Conflict => Results.Conflict(new { error = result.ErrorMessage }),
                AuthUpgradeError.NotFound => Results.NotFound(new { error = result.ErrorMessage }),
                _ => Results.BadRequest(new { error = result.ErrorMessage })
            };
        });

        app.MapPost("/api/auth/link/oauth", async (LinkOAuthRequest req, ClaimsPrincipal user, AuthService auth, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();

            var result = await auth.LinkOAuthAsync(userId, req, ct);
            return result.Error switch
            {
                AuthUpgradeError.None => Results.Ok(result.Auth),
                AuthUpgradeError.Conflict => Results.Conflict(new { error = result.ErrorMessage }),
                AuthUpgradeError.NotFound => Results.NotFound(new { error = result.ErrorMessage }),
                _ => Results.BadRequest(new { error = result.ErrorMessage })
            };
        }).RequireAuthorization();

        return app;
    }
}
