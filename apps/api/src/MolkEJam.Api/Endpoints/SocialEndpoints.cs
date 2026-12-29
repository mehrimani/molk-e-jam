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

        app.MapPost("/api/notifications/push-tokens", async (RegisterPushTokenRequest req, ClaimsPrincipal user, IPushTokenService pushTokens, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            var result = await pushTokens.RegisterAsync(userId, req.Token, req.Platform, ct);
            return result.Success
                ? Results.Ok(result.Response)
                : Results.BadRequest(new { error = result.ErrorCode, message = result.ErrorMessage });
        }).RequireAuthorization();

        app.MapPost("/api/notifications/push-tokens/unregister", async (UnregisterPushTokenRequest req, ClaimsPrincipal user, IPushTokenService pushTokens, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            var unregistered = await pushTokens.UnregisterAsync(userId, req.Token, ct);
            return Results.Ok(new { unregistered });
        }).RequireAuthorization();

        app.MapDelete("/api/notifications/push-tokens", async (string? token, ClaimsPrincipal user, IPushTokenService pushTokens, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            if (string.IsNullOrWhiteSpace(token))
                return Results.BadRequest(new { error = "invalid_push_token", message = "Query parameter 'token' is required." });
            var unregistered = await pushTokens.UnregisterAsync(userId, token, ct);
            return Results.Ok(new { unregistered });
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
