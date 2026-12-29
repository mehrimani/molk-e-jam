using System.Security.Claims;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Endpoints;

public static class SeasonEndpoints
{
    public static IEndpointRouteBuilder MapSeasonEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/season/current", async (ClaimsPrincipal user, ISeasonService seasons, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            var overview = await seasons.GetCurrentSeasonAsync(userId, ct);
            return overview is null ? Results.NotFound() : Results.Ok(overview);
        }).RequireAuthorization();

        app.MapPost("/api/season/claim/{tier:int}", async (int tier, ClaimSeasonTierRequest? req, ClaimsPrincipal user, ISeasonService seasons, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await seasons.ClaimTierRewardAsync(userId, tier, req?.Track ?? "free", ct)).ToHttpResult();
        }).RequireAuthorization();

        app.MapPost("/api/season/royal-pass/unlock", async (ClaimsPrincipal user, ISeasonService seasons, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await seasons.UnlockRoyalPassAsync(userId, ct)).ToHttpResult();
        }).RequireAuthorization();

        return app;
    }
}
