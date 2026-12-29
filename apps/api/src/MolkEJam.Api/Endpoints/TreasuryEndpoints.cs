using System.Security.Claims;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Endpoints;

public static class TreasuryEndpoints
{
    public static IEndpointRouteBuilder MapTreasuryEndpoints(this IEndpointRouteBuilder app, bool enableDevEndpoints)
    {
        if (enableDevEndpoints)
        {
            app.MapPost("/api/treasury/grant", async (GrantCosmeticRequest req, ClaimsPrincipal user, ITreasuryService treasury, CancellationToken ct) =>
            {
                var userId = user.GetUserId();
                if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
                var result = await treasury.GrantCosmeticAsync(userId, req.CosmeticId, req.Source ?? "dev_grant", ct);
                return result.Success
                    ? Results.Ok(result)
                    : EndpointResults.Error(StatusCodes.Status400BadRequest, result.ErrorMessage, result.ErrorCode);
            }).RequireAuthorization();
        }

        app.MapGet("/api/treasury", async (ClaimsPrincipal user, ITreasuryService treasury, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            var overview = await treasury.GetTreasuryAsync(userId, ct);
            return overview is null ? Results.NotFound() : Results.Ok(overview);
        }).RequireAuthorization();

        app.MapPut("/api/treasury/loadout", async (UpdateLoadoutRequest req, ClaimsPrincipal user, ITreasuryService treasury, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await treasury.UpdateLoadoutAsync(userId, req, ct)).ToHttpResult();
        }).RequireAuthorization();

        return app;
    }
}
