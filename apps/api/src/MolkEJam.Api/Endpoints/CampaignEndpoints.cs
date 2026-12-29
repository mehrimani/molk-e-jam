using System.Security.Claims;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Endpoints;

public static class CampaignEndpoints
{
    public static IEndpointRouteBuilder MapCampaignEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/campaign", async (ClaimsPrincipal user, CampaignService campaign, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return Results.Ok(await campaign.GetOverviewAsync(userId, ct));
        }).RequireAuthorization();

        app.MapPost("/api/campaign/{chapter:int}/start", async (int chapter, StartCampaignRequest? req, ClaimsPrincipal user, CampaignService campaign, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            var result = await campaign.StartChapterAsync(userId, chapter, req?.TokenId, ct);
            return result.Error switch
            {
                CampaignStartError.None => Results.Ok(result.Response),
                CampaignStartError.ChapterLocked => EndpointResults.Error(StatusCodes.Status403Forbidden, result.ErrorMessage, "chapter_locked"),
                CampaignStartError.HeroNotOwned => EndpointResults.Error(StatusCodes.Status403Forbidden, result.ErrorMessage, "hero_not_owned"),
                CampaignStartError.UserNotFound => EndpointResults.Error(StatusCodes.Status404NotFound, result.ErrorMessage, "user_not_found"),
                _ => EndpointResults.Error(StatusCodes.Status400BadRequest, result.ErrorMessage, "invalid_chapter")
            };
        }).RequireAuthorization();

        return app;
    }
}
