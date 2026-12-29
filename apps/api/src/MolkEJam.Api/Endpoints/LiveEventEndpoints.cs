using System.Security.Claims;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Endpoints;

public static class LiveEventEndpoints
{
    public static IEndpointRouteBuilder MapLiveEventEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/events/active", async (ClaimsPrincipal user, LiveEventService liveEvents, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return Results.Ok(await liveEvents.GetActiveEventAsync(userId, ct));
        }).RequireAuthorization();

        app.MapPost("/api/events/{eventId}/play", async (string eventId, PlayLiveEventRequest? req, ClaimsPrincipal user, LiveEventService liveEvents, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await liveEvents.PlayEventAsync(userId, eventId, req?.TokenId, ct)).ToHttpResult();
        }).RequireAuthorization();

        app.MapPost("/api/events/{eventId}/milestones/{milestoneIndex:int}/claim", async (string eventId, int milestoneIndex, ClaimsPrincipal user, LiveEventService liveEvents, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await liveEvents.ClaimMilestoneAsync(userId, eventId, milestoneIndex, ct)).ToHttpResult();
        }).RequireAuthorization();

        return app;
    }
}
