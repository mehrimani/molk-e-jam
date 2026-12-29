using System.Security.Claims;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Endpoints;

public static class LeagueEndpoints
{
    public static IEndpointRouteBuilder MapLeagueEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/leaderboard", async (int? limit, string? scope, ClaimsPrincipal user, RankedLeagueService rankedLeague, CancellationToken ct) =>
            Results.Ok(await rankedLeague.GetLeaderboardAsync(limit ?? 50, scope ?? "global", user.GetUserId(), ct)));

        app.MapGet("/api/league/me", async (ClaimsPrincipal user, RankedLeagueService rankedLeague, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            var status = await rankedLeague.GetLeagueMeAsync(userId, ct);
            return status is null ? Results.NotFound() : Results.Ok(status);
        }).RequireAuthorization();

        return app;
    }
}
