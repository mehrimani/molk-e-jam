namespace MolkEJam.Api.Services;

public sealed class QuestsAndAchievementsSettlementHook(IServiceScopeFactory scopeFactory) : IMatchSettlementHook
{
    public async Task OnMatchSettledAsync(MatchSettlementContext context, CancellationToken ct = default)
    {
        using var scope = scopeFactory.CreateScope();
        var service = scope.ServiceProvider.GetRequiredService<IQuestsAndAchievementsService>();
        await service.ApplyMatchSettlementAsync(context, ct);
    }
}
