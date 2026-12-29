using System.Security.Claims;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Endpoints;

public static class ChestEndpoints
{
    public static IEndpointRouteBuilder MapChestEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/chests", async (ClaimsPrincipal user, IChestService chests, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return Results.Ok(await chests.GetOverviewAsync(userId, ct));
        }).RequireAuthorization();

        app.MapPost("/api/chests/free/open", async (ClaimsPrincipal user, IChestService chests, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await chests.OpenFreeChestAsync(userId, ct)).ToHttpResult();
        }).RequireAuthorization();

        app.MapPost("/api/chests/{id}/start", async (string id, ClaimsPrincipal user, IChestService chests, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await chests.StartVictoryChestAsync(userId, id, ct)).ToHttpResult();
        }).RequireAuthorization();

        app.MapPost("/api/chests/{id}/open", async (string id, ClaimsPrincipal user, IChestService chests, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await chests.OpenVictoryChestAsync(userId, id, ct)).ToHttpResult();
        }).RequireAuthorization();

        app.MapPost("/api/chests/{id}/speedup", async (string id, ClaimsPrincipal user, IChestService chests, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await chests.SpeedupVictoryChestAsync(userId, id, ct)).ToHttpResult();
        }).RequireAuthorization();

        return app;
    }
}
