using Microsoft.AspNetCore.SignalR;
using MolkEJam.Api.Localization;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Api.Hubs;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;

public sealed record MatchStandingDto(
    string PlayerId,
    string? UserId,
    string Name,
    string TokenId,
    bool Bankrupt,
    int FarrahBadges,
    int Money,
    int NetWorth,
    bool BotTakeoverActivated
);

public sealed record MatchSummaryDto(
    Guid MatchId,
    string RoomCode,
    string Mode,
    string WinnerPlayerId,
    string WinnerName,
    string Reason,
    int CyclesPlayed,
    DateTime CompletedAtUtc,
    IReadOnlyList<MatchStandingDto> Standings
);

public sealed record MatchSettlementContext(
    Guid MatchId,
    GameRoom Room,
    MatchSummaryDto Summary
);

/// <summary>
/// Extensible settlement hook for downstream meta-game systems (#6, #7, #8, #9, #13, #14, #15).
/// Registered via DI as IEnumerable&lt;IMatchSettlementHook&gt;.
/// </summary>
public interface IMatchSettlementHook
{
    Task OnMatchSettledAsync(MatchSettlementContext context, CancellationToken ct = default);
}

public interface IMatchSettlementService
{
    Task<MatchSummaryDto?> SettleIfGameOverAsync(GameRoom room, CancellationToken ct = default);
}

public sealed class MatchSettlementService(
    IServiceScopeFactory scopeFactory,
    IHubContext<GameHub> hubContext,
    TimeProvider timeProvider,
    IEnumerable<IMatchSettlementHook> hooks,
    ILogger<MatchSettlementService> logger) : IMatchSettlementService
{
    public async Task<MatchSummaryDto?> SettleIfGameOverAsync(GameRoom room, CancellationToken ct = default)
    {
        if (room.Settled || room.State is null || room.State.Phase != "game_over" || room.State.Winner is null)
            return null;

        if (room.MatchId == Guid.Empty)
            room.MatchId = Guid.NewGuid();

        var completedAtUtc = timeProvider.GetUtcNow().UtcDateTime;
        var winner = room.State.Winner;
        var winnerName = room.State.Players.FirstOrDefault(p => p.Id == winner.PlayerId)?.Name ?? ApiText.Get("defaults.unknown_winner");

        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var alreadyRecorded = await db.MatchHistory.AnyAsync(m => m.MatchId == room.MatchId, ct);
        if (alreadyRecorded)
        {
            room.Settled = true;
            room.HistoryRecorded = true;
            return null;
        }

        room.Settled = true;
        room.HistoryRecorded = true;

        db.MatchHistory.Add(new MatchHistoryEntity
        {
            MatchId = room.MatchId,
            RoomCode = room.RoomCode,
            WinnerName = winnerName,
            Reason = winner.Reason,
            CyclesPlayed = room.State.Cycle,
            CompletedAtUtc = completedAtUtc
        });
        await db.SaveChangesAsync(ct);

        var standings = BuildStandings(room);
        var summary = new MatchSummaryDto(
            MatchId: room.MatchId,
            RoomCode: room.RoomCode,
            Mode: room.Mode,
            WinnerPlayerId: winner.PlayerId,
            WinnerName: winnerName,
            Reason: winner.Reason,
            CyclesPlayed: room.State.Cycle,
            CompletedAtUtc: completedAtUtc,
            Standings: standings
        );

        var context = new MatchSettlementContext(room.MatchId, room, summary);
        foreach (var hook in hooks)
        {
            try
            {
                await hook.OnMatchSettledAsync(context, ct);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Settlement hook {HookType} failed for match {MatchId}", hook.GetType().Name, room.MatchId);
            }
        }

        await hubContext.Clients.Group(room.RoomCode).SendAsync("MatchSummaryReady", summary, ct);
        return summary;
    }

    private static IReadOnlyList<MatchStandingDto> BuildStandings(GameRoom room)
    {
        var state = room.State!;
        return state.Players
            .Select(p =>
            {
                var member = room.Members.FirstOrDefault(m => m.PlayerId == p.Id);
                var netWorth = ComputeNetWorth(state, p);
                return new MatchStandingDto(
                    PlayerId: p.Id,
                    UserId: member?.UserId,
                    Name: p.Name,
                    TokenId: p.TokenId,
                    Bankrupt: p.Bankrupt,
                    FarrahBadges: p.FarrahBadges,
                    Money: p.Money,
                    NetWorth: netWorth,
                    BotTakeoverActivated: member?.BotTakeoverActive ?? p.BotTakeover
                );
            })
            .OrderBy(s => s.Bankrupt)
            .ThenByDescending(s => s.FarrahBadges)
            .ThenByDescending(s => s.NetWorth)
            .ToList();
    }

    private static int ComputeNetWorth(GameState state, PlayerState player)
    {
        if (player.Bankrupt) return 0;
        var total = player.Money;
        foreach (var (tileId, prop) in state.Properties)
        {
            if (prop.OwnerId != player.Id) continue;
            var tile = GameDataLoader.Tiles[tileId];
            var basePrice = tile.Price ?? 0;
            total += prop.Mortgaged ? basePrice / 2 : basePrice;
            if (prop.Level > 0 && tile.BuildCost.HasValue)
                total += prop.Level * tile.BuildCost.Value;
        }
        return total;
    }
}
