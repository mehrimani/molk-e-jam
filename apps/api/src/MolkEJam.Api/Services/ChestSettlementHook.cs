namespace MolkEJam.Api.Services;

public sealed class ChestSettlementHook(IServiceScopeFactory scopeFactory) : IMatchSettlementHook
{
    public const int MinimumValidCycles = 4;

    public async Task OnMatchSettledAsync(MatchSettlementContext context, CancellationToken ct = default)
    {
        if (!MatchEligibility.IsEligibleForMetaProgression(context.Room) || context.Summary.CyclesPlayed < MatchEligibility.MinValidCycles)
            return;

        var winnerStanding = context.Summary.Standings
            .FirstOrDefault(s => s.PlayerId == context.Summary.WinnerPlayerId);

        if (winnerStanding is null || string.IsNullOrWhiteSpace(winnerStanding.UserId) || winnerStanding.BotTakeoverActivated)
            return;

        using var scope = scopeFactory.CreateScope();
        var chestService = scope.ServiceProvider.GetRequiredService<IChestService>();
        await chestService.GrantVictoryChestForMatchAsync(winnerStanding.UserId, context.MatchId, ct);
    }
}
