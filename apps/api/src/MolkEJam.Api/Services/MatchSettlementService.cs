using System.Text.Json;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Api.Hubs;
using MolkEJam.Api.Localization;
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

public sealed record SettlementOutboxPayload(
    MatchSummaryDto Summary,
    bool IsRanked,
    int? CampaignChapter,
    string? CampaignUserId,
    string? LiveEventId,
    bool Started,
    List<RoomMember> Members
);

/// <summary>
/// Extensible settlement hook for downstream meta-game systems (#6, #7, #8, #9, #13, #14, #15).
/// Registered via DI as IEnumerable&lt;IMatchSettlementHook&gt;.
/// Implementations MUST be idempotent for SettlementOutbox retries.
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
    MolkEJamMetrics metrics,
    ILogger<MatchSettlementService> logger) : IMatchSettlementService
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public async Task<MatchSummaryDto?> SettleIfGameOverAsync(GameRoom room, CancellationToken ct = default)
    {
        if (room.Settled || room.State is null || room.State.Phase != "game_over" || room.State.Winner is null)
            return null;

        if (room.MatchId == Guid.Empty)
            room.MatchId = Guid.NewGuid();

        var completedAtUtc = timeProvider.GetUtcNow().UtcDateTime;
        var winner = room.State.Winner;
        var winnerName = room.State.Players.FirstOrDefault(p => p.Id == winner.PlayerId)?.Name ?? ApiText.Get("defaults.unknown_winner");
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

        var outboxPayload = JsonSerializer.Serialize(new SettlementOutboxPayload(
            Summary: summary,
            IsRanked: room.IsRanked,
            CampaignChapter: room.CampaignChapter,
            CampaignUserId: room.CampaignUserId,
            LiveEventId: room.LiveEventId,
            Started: room.Started,
            Members: room.Members.ToList()), JsonOpts);

        var hookList = hooks.ToList();
        var outboxEntries = new Dictionary<string, SettlementOutboxEntity>(StringComparer.Ordinal);

        using (var scope = scopeFactory.CreateScope())
        {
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

            foreach (var hook in hookList)
            {
                var hookName = hook.GetType().Name;
                var entry = new SettlementOutboxEntity
                {
                    MatchId = room.MatchId,
                    RoomCode = room.RoomCode,
                    HookName = hookName,
                    PayloadJson = outboxPayload,
                    Status = "pending",
                    Attempts = 0,
                    NextRetryAtUtc = completedAtUtc,
                    CreatedAtUtc = completedAtUtc
                };
                outboxEntries[hookName] = entry;
                db.SettlementOutbox.Add(entry);
            }

            await db.SaveChangesAsync(ct);
        }

        var context = new MatchSettlementContext(room.MatchId, room, summary);
        foreach (var hook in hookList)
        {
            var hookName = hook.GetType().Name;
            var entry = outboxEntries[hookName];
            await ExecuteAndRecordHookAsync(hook, context, entry, ct);
        }

        await hubContext.Clients.Group(room.RoomCode).SendAsync("MatchSummaryReady", summary, ct);
        return summary;
    }

    private async Task ExecuteAndRecordHookAsync(
        IMatchSettlementHook hook,
        MatchSettlementContext context,
        SettlementOutboxEntity entry,
        CancellationToken ct)
    {
        var hookName = hook.GetType().Name;
        var now = timeProvider.GetUtcNow().UtcDateTime;
        try
        {
            await hook.OnMatchSettledAsync(context, ct);
            using var scope = scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var row = await db.SettlementOutbox.FirstOrDefaultAsync(o => o.Id == entry.Id, ct);
            if (row is not null)
            {
                row.Status = "completed";
                row.Attempts++;
                row.CompletedAtUtc = now;
                row.LastError = null;
                await db.SaveChangesAsync(ct);
            }
        }
        catch (Exception ex)
        {
            metrics.RecordSettlementHookFailure(hookName);
            logger.LogError(ex, "Settlement hook {HookType} failed for match {MatchId}; scheduled in outbox for retry.", hookName, context.MatchId);
            try
            {
                using var scope = scopeFactory.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var row = await db.SettlementOutbox.FirstOrDefaultAsync(o => o.Id == entry.Id, ct);
                if (row is not null)
                {
                    row.Attempts++;
                    row.LastError = ex.Message.Length > 500 ? ex.Message[..500] : ex.Message;
                    row.NextRetryAtUtc = now.Add(SettlementOutboxWorker.ComputeBackoff(row.Attempts));
                    await db.SaveChangesAsync(ct);
                }
            }
            catch (Exception dbEx)
            {
                logger.LogError(dbEx, "Failed to update SettlementOutbox failure state for match {MatchId} hook {HookType}", context.MatchId, hookName);
            }
        }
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

public sealed class SettlementOutboxWorker(
    IServiceScopeFactory scopeFactory,
    IEnumerable<IMatchSettlementHook> hooks,
    TimeProvider timeProvider,
    MolkEJamMetrics metrics,
    ILogger<SettlementOutboxWorker> logger) : BackgroundService
{
    public const int MaxAttempts = 10;
    private static readonly TimeSpan PollInterval = TimeSpan.FromSeconds(15);
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public static TimeSpan ComputeBackoff(int attempts)
    {
        var seconds = Math.Min(3600, 10 * Math.Pow(2, Math.Clamp(attempts - 1, 0, 10)));
        return TimeSpan.FromSeconds(seconds);
    }

    public async Task<int> ProcessPendingAsync(int batchSize = 25, CancellationToken ct = default)
    {
        var hookMap = hooks.ToDictionary(h => h.GetType().Name, StringComparer.Ordinal);
        var now = timeProvider.GetUtcNow().UtcDateTime;

        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var pending = await db.SettlementOutbox
            .Where(o => o.Status == "pending" && o.NextRetryAtUtc <= now)
            .OrderBy(o => o.NextRetryAtUtc)
            .Take(batchSize)
            .ToListAsync(ct);

        var processed = 0;
        foreach (var row in pending)
        {
            if (!hookMap.TryGetValue(row.HookName, out var hook))
            {
                row.Status = "dead_letter";
                row.LastError = $"Hook '{row.HookName}' not registered.";
                await db.SaveChangesAsync(ct);
                continue;
            }

            try
            {
                var payload = JsonSerializer.Deserialize<SettlementOutboxPayload>(row.PayloadJson, JsonOpts);
                if (payload is null)
                {
                    row.Status = "dead_letter";
                    row.LastError = "Invalid outbox payload JSON.";
                    await db.SaveChangesAsync(ct);
                    continue;
                }

                var room = new GameRoom
                {
                    MatchId = payload.Summary.MatchId,
                    RoomCode = payload.Summary.RoomCode,
                    Mode = payload.Summary.Mode,
                    IsRanked = payload.IsRanked,
                    CampaignChapter = payload.CampaignChapter,
                    CampaignUserId = payload.CampaignUserId,
                    LiveEventId = payload.LiveEventId,
                    Started = payload.Started,
                    Settled = true,
                    HistoryRecorded = true
                };
                room.Members.AddRange(payload.Members);

                metrics.RecordSettlementOutboxRetry(row.HookName);
                await hook.OnMatchSettledAsync(new MatchSettlementContext(payload.Summary.MatchId, room, payload.Summary), ct);

                row.Status = "completed";
                row.Attempts++;
                row.CompletedAtUtc = now;
                row.LastError = null;
                processed++;
            }
            catch (Exception ex)
            {
                row.Attempts++;
                row.LastError = ex.Message.Length > 500 ? ex.Message[..500] : ex.Message;
                if (row.Attempts >= MaxAttempts)
                {
                    row.Status = "dead_letter";
                    logger.LogError(ex, "SettlementOutbox entry {OutboxId} ({HookName}) moved to dead_letter after {Attempts} attempts.", row.Id, row.HookName, row.Attempts);
                }
                else
                {
                    row.NextRetryAtUtc = now.Add(ComputeBackoff(row.Attempts));
                    logger.LogWarning(ex, "SettlementOutbox retry {Attempt} failed for {HookName} match {MatchId}.", row.Attempts, row.HookName, row.MatchId);
                }
            }

            await db.SaveChangesAsync(ct);
        }

        return processed;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await Task.Delay(PollInterval, timeProvider, stoppingToken);
                await ProcessPendingAsync(ct: stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "SettlementOutboxWorker cycle failed.");
            }
        }
    }
}
