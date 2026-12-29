namespace MolkEJam.Api.Services;

public sealed class LiveEventSettlementHook(IServiceScopeFactory scopeFactory) : IMatchSettlementHook
{
    public async Task OnMatchSettledAsync(MatchSettlementContext context, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(context.Room.LiveEventId) ||
            !MatchEligibility.IsEligibleForMetaProgression(context.Room))
            return;

        using var scope = scopeFactory.CreateScope();
        var liveEventService = scope.ServiceProvider.GetRequiredService<LiveEventService>();
        await liveEventService.RecordMatchPointsAsync(context.Room.LiveEventId, context.Summary, ct);
    }
}
