using System.Security.Claims;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Endpoints;

public static class ProfileEndpoints
{
    public static IEndpointRouteBuilder MapProfileEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/profile/me", async (ClaimsPrincipal user, AuthService auth, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            var profile = await auth.GetProfileAsync(userId, ct);
            return profile is null ? Results.NotFound() : Results.Ok(profile);
        }).RequireAuthorization();

        app.MapPost("/api/profile/starter-heroes", async (SelectStarterHeroesRequest req, ClaimsPrincipal user, AuthService auth, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();

            var result = await auth.SelectStarterHeroesAsync(userId, req.HeroIds, ct);
            return result.Error switch
            {
                StarterSelectionError.None => Results.Ok(result.Profile),
                StarterSelectionError.NotFound => Results.NotFound(new { error = result.ErrorMessage }),
                StarterSelectionError.AlreadyLocked => Results.Conflict(new { error = result.ErrorMessage }),
                _ => Results.BadRequest(new { error = result.ErrorMessage })
            };
        }).RequireAuthorization();

        return app;
    }
}
