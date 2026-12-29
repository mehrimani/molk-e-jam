using System.Security.Claims;
using MolkEJam.Api.Services;

namespace MolkEJam.Api.Endpoints;

public static class MarketEndpoints
{
    public static IEndpointRouteBuilder MapMarketEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/market", async (ClaimsPrincipal user, IMarketService market, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            var overview = await market.GetMarketAsync(userId, ct);
            return overview is null ? Results.NotFound() : Results.Ok(overview);
        }).RequireAuthorization();

        app.MapPost("/api/market/purchase", async (MarketPurchaseRequest req, ClaimsPrincipal user, IMarketService market, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await market.PurchaseDailyCosmeticAsync(userId, req, ct)).ToHttpResult();
        }).RequireAuthorization();

        app.MapPost("/api/market/iap/initiate", async (IapInitiateRequest req, ClaimsPrincipal user, IMarketService market, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await market.InitiateIapAsync(userId, req, ct)).ToHttpResult();
        }).RequireAuthorization();

        app.MapPost("/api/market/iap/verify", async (IapVerifyRequest req, ClaimsPrincipal user, IMarketService market, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return (await market.VerifyIapAsync(userId, req, ct)).ToHttpResult();
        }).RequireAuthorization();

        return app;
    }
}
