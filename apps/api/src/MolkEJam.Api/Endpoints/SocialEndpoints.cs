using System.Security.Claims;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Endpoints;

public static class SocialEndpoints
{
    public static IEndpointRouteBuilder MapSocialEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/notifications", async (int? limit, ClaimsPrincipal user, INotificationService notifications, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return Results.Ok(await notifications.GetNotificationsAsync(userId, limit ?? 50, ct));
        }).RequireAuthorization();

        app.MapPost("/api/notifications/read-all", async (ClaimsPrincipal user, INotificationService notifications, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return Results.Ok(await notifications.MarkAllReadAsync(userId, ct));
        }).RequireAuthorization();

        app.MapGet("/api/friends", async (ClaimsPrincipal user, SocialService social, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return Results.Ok(await social.GetFriendsAsync(userId, ct));
        }).RequireAuthorization();

        app.MapPost("/api/friends/request", async (FriendRequestDto req, ClaimsPrincipal user, SocialService social, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await social.RequestFriendByTagAsync(userId, req.PlayerTag, ct)).ToHttpResult();
        }).RequireAuthorization();

        app.MapPost("/api/friends/{id}/accept", async (string id, ClaimsPrincipal user, SocialService social, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await social.AcceptFriendRequestAsync(userId, id, ct)).ToHttpResult();
        }).RequireAuthorization();

        return app;
    }
}
