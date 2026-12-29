using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Api.Services;
using MolkEJam.Engine;

namespace MolkEJam.Api.Endpoints;

public static class DashboardEndpoints
{
    public static IEndpointRouteBuilder MapDashboardEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/health", () => Results.Ok(new { status = "ok", service = "MolkEJam.Api", runtime = ".NET 11" }));

        app.MapGet("/api/dashboard", async (ClaimsPrincipal user, IDashboardService dashboard, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            var snapshot = await dashboard.GetSnapshotAsync(userId, ct);
            return snapshot is null ? Results.NotFound() : Results.Ok(snapshot);
        }).RequireAuthorization();

        app.MapGet("/api/rooms", (RoomManager rooms) => Results.Ok(rooms.ListPublicRooms()));

        app.MapGet("/api/history", async (AppDbContext db) =>
            Results.Ok(await db.MatchHistory.OrderByDescending(m => m.CompletedAtUtc).Take(20).ToListAsync()));

        app.MapGet("/api/heroes", () => Results.Ok(GameDataLoader.Tokens));

        app.MapGet("/api/heroes/stats", async (ClaimsPrincipal user, TelemetryService telemetry, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            var stats = await telemetry.GetHeroStatsAsync(userId, ct);
            return stats is null ? Results.NotFound() : Results.Ok(stats);
        }).RequireAuthorization();

        app.MapGet("/api/analytics/weekly-farrah", async (ClaimsPrincipal user, TelemetryService telemetry, CancellationToken ct) =>
        {
            var userId = user.GetUserId();
            if (string.IsNullOrWhiteSpace(userId)) return Results.Unauthorized();
            return Results.Ok(await telemetry.GetWeeklyFarrahAsync(userId, ct));
        }).RequireAuthorization();

        return app;
    }
}
