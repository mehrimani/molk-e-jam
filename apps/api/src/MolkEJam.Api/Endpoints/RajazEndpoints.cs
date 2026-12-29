using System.Security.Claims;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Endpoints;

public static class RajazEndpoints
{
    public static IEndpointRouteBuilder MapRajazEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/rajaz", async (ClaimsPrincipal user, RajazService rajaz, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            var catalog = await rajaz.GetCatalogAsync(userId, ct);
            return catalog is null ? Results.NotFound() : Results.Ok(catalog);
        }).RequireAuthorization();

        app.MapPut("/api/rajaz/pins", async (UpdateRajazPinsRequest req, ClaimsPrincipal user, RajazService rajaz, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            var result = await rajaz.UpdatePinsAsync(userId, req.VerseIds, ct);
            return result.Error switch
            {
                RajazPinError.None => Results.Ok(result.Response),
                RajazPinError.UserNotFound => EndpointResults.Error(StatusCodes.Status404NotFound, result.ErrorMessage, result.ErrorCode),
                _ => EndpointResults.Error(StatusCodes.Status400BadRequest, result.ErrorMessage, result.ErrorCode)
            };
        }).RequireAuthorization();

        return app;
    }
}
