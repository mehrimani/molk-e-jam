using System.Security.Claims;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Endpoints;

public static class QuestAchievementEndpoints
{
    public static IEndpointRouteBuilder MapQuestAchievementEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/quests", async (ClaimsPrincipal user, IQuestsAndAchievementsService qa, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            var result = await qa.GetDailyQuestsAsync(userId, ct);
            return result is null ? Results.NotFound() : Results.Ok(result);
        }).RequireAuthorization();

        app.MapPost("/api/quests/{id}/reroll", async (string id, ClaimsPrincipal user, IQuestsAndAchievementsService qa, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await qa.RerollDailyQuestAsync(userId, id, ct)).ToHttpResult();
        }).RequireAuthorization();

        app.MapPost("/api/quests/{id}/claim", async (string id, ClaimsPrincipal user, IQuestsAndAchievementsService qa, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await qa.ClaimDailyQuestAsync(userId, id, ct)).ToHttpResult();
        }).RequireAuthorization();

        app.MapGet("/api/achievements", async (ClaimsPrincipal user, IQuestsAndAchievementsService qa, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            var result = await qa.GetAchievementsAsync(userId, ct);
            return result is null ? Results.NotFound() : Results.Ok(result);
        }).RequireAuthorization();

        app.MapPost("/api/achievements/{id}/claim", async (string id, ClaimsPrincipal user, IQuestsAndAchievementsService qa, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await qa.ClaimAchievementAsync(userId, id, ct)).ToHttpResult();
        }).RequireAuthorization();

        app.MapPut("/api/achievements/pin", async (PinAchievementsRequest req, ClaimsPrincipal user, IQuestsAndAchievementsService qa, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await qa.PinAchievementsAsync(userId, req.AchievementIds, ct)).ToHttpResult();
        }).RequireAuthorization();

        return app;
    }
}
