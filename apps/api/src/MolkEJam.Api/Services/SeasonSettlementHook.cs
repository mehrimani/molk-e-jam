namespace MolkEJam.Api.Services;

public sealed class SeasonSettlementHook(IServiceScopeFactory scopeFactory) : IMatchSettlementHook
{
    public async Task OnMatchSettledAsync(MatchSettlementContext context, CancellationToken ct = default)
    {
        using var scope = scopeFactory.CreateScope();
        var seasonService = scope.ServiceProvider.GetRequiredService<ISeasonService>();
        await seasonService.RecordMatchSeasonXpAsync(context, ct);
    }
}
