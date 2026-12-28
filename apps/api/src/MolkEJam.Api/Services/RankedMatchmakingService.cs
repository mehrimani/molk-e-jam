using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Api.Hubs;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;

public sealed record RankedQueueStatusDto(
    bool InQueue,
    int QueueSize,
    int Mmr,
    int CurrentMmrRange,
    DateTime? EnqueuedAtUtc
);

public sealed record MatchFoundPlayerDto(
    string PlayerId,
    string UserId,
    string DisplayName,
    string TokenId
);

public sealed record MatchFoundEventDto(
    string RoomCode,
    Guid MatchId,
    string Mode,
    bool IsRanked,
    IReadOnlyList<MatchFoundPlayerDto> Players
);

public sealed class RankedMatchmakingService(
    IMatchmakingQueueStore queueStore,
    IServiceScopeFactory scopeFactory,
    RoomManager roomManager,
    TurnTimerService turnTimers,
    IHubContext<PresenceHub> presenceHub,
    TimeProvider timeProvider)
{
    public const int RankedPlayersPerMatch = 4;
    public const int QuickMatchMinPlayers = 2;
    public const int QuickMatchMaxPlayers = 4;
    public const int BaseMmrSpread = 150;
    public const int MmrSpreadExpansionStep = 100;
    public const int MmrExpansionIntervalSeconds = 15;

    private readonly SemaphoreSlim _matchGate = new(1, 1);
    private readonly SemaphoreSlim _quickGate = new(1, 1);
    private readonly List<RankedQueueEntry> _quickQueue = [];

    public static int ComputeAllowedMmrSpread(double waitedSeconds)
    {
        var steps = Math.Max(0, (int)Math.Floor(waitedSeconds / MmrExpansionIntervalSeconds));
        return BaseMmrSpread + steps * MmrSpreadExpansionStep;
    }

    public async Task<RankedQueueStatusDto> JoinQueueAsync(
        string userId,
        string connectionId,
        string? tokenId,
        string? partyId,
        CancellationToken ct = default)
    {
        if (!string.IsNullOrWhiteSpace(partyId))
            throw new HubException("لیگِ شاهنشاهی منحصراً به‌صورت ورود انفرادی (Solo Queue) برگزار می‌شود و ورود گروهی مجاز نیست.");

        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var profile = await db.PlayerProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == userId, ct)
            ?? throw new HubException("پروفایل بازیکن پیدا نشد.");

        var now = timeProvider.GetUtcNow().UtcDateTime;
        if (profile.QueueBanUntilUtc.HasValue && profile.QueueBanUntilUtc.Value > now)
        {
            var mins = (int)Math.Ceiling((profile.QueueBanUntilUtc.Value - now).TotalMinutes);
            throw new HubException($"به دلیل ترک بازی در لیگِ شاهنشاهی، تا {mins} دقیقهٔ دیگر امکان ورود به صف وجود ندارد.");
        }

        var heroAccess = HeroAccessPolicy.Resolve(profile, tokenId, takenTokens: null, allowGuestFallback: false);
        if (!heroAccess.Allowed)
            throw new HubException(heroAccess.ErrorMessage ?? HeroAccessPolicy.HeroNotOwnedMessageFa);

        var chosenToken = heroAccess.TokenId;

        var existing = await queueStore.GetAsync(userId, ct);
        var enqueuedAt = existing?.EnqueuedAtUtc ?? now;
        var entry = new RankedQueueEntry(userId, profile.DisplayName, chosenToken, profile.Mmr, connectionId, enqueuedAt);
        await queueStore.EnqueueAsync(entry, ct);

        await TryFormMatchesAsync(ct);

        var stillQueued = await queueStore.GetAsync(userId, ct);
        var all = await queueStore.ListAllAsync(ct);
        var waited = stillQueued is not null ? Math.Max(0, (now - stillQueued.EnqueuedAtUtc).TotalSeconds) : 0;

        var status = new RankedQueueStatusDto(
            InQueue: stillQueued is not null,
            QueueSize: all.Count,
            Mmr: profile.Mmr,
            CurrentMmrRange: ComputeAllowedMmrSpread(waited),
            EnqueuedAtUtc: stillQueued?.EnqueuedAtUtc
        );

        await presenceHub.Clients.Client(connectionId).SendAsync("QueueStatusUpdated", status, ct);
        return status;
    }

    public async Task<RankedQueueStatusDto> LeaveQueueAsync(string userId, string connectionId, CancellationToken ct = default)
    {
        await queueStore.RemoveAsync(userId, ct);
        var all = await queueStore.ListAllAsync(ct);
        var status = new RankedQueueStatusDto(false, all.Count, 0, BaseMmrSpread, null);
        await presenceHub.Clients.Client(connectionId).SendAsync("QueueStatusUpdated", status, ct);
        return status;
    }

    public async Task<RankedQueueStatusDto> JoinQuickMatchQueueAsync(
        string userId,
        string connectionId,
        string? tokenId,
        CancellationToken ct = default)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var profile = await db.PlayerProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == userId, ct)
            ?? throw new HubException("پروفایل بازیکن پیدا نشد.");

        var heroAccess = HeroAccessPolicy.Resolve(profile, tokenId, takenTokens: null, allowGuestFallback: false);
        if (!heroAccess.Allowed)
            throw new HubException(heroAccess.ErrorMessage ?? HeroAccessPolicy.HeroNotOwnedMessageFa);

        var now = timeProvider.GetUtcNow().UtcDateTime;
        List<RankedQueueEntry>? matchedGroup = null;
        int queueSize;
        DateTime? enqueuedAt = null;
        bool inQueue;

        await _quickGate.WaitAsync(ct);
        try
        {
            _quickQueue.RemoveAll(e => string.Equals(e.UserId, userId, StringComparison.Ordinal));
            var entry = new RankedQueueEntry(userId, profile.DisplayName, heroAccess.TokenId, profile.Mmr, connectionId, now);
            _quickQueue.Add(entry);

            if (_quickQueue.Count >= QuickMatchMinPlayers)
            {
                var takeCount = Math.Min(QuickMatchMaxPlayers, _quickQueue.Count);
                matchedGroup = _quickQueue.Take(takeCount).ToList();
                _quickQueue.RemoveRange(0, takeCount);
            }

            var still = _quickQueue.FirstOrDefault(e => string.Equals(e.UserId, userId, StringComparison.Ordinal));
            inQueue = still is not null;
            enqueuedAt = still?.EnqueuedAtUtc;
            queueSize = _quickQueue.Count;
        }
        finally
        {
            _quickGate.Release();
        }

        if (matchedGroup is not null)
        {
            var room = roomManager.CreateQuickMatchRoom(
                matchedGroup.Select(e => (e.UserId, e.DisplayName, e.TokenId)).ToList());

            await turnTimers.ScheduleAndBroadcastAsync(room, ct);

            var matchEvent = new MatchFoundEventDto(
                RoomCode: room.RoomCode,
                MatchId: room.MatchId,
                Mode: room.Mode,
                IsRanked: false,
                Players: room.Members.Select(m => new MatchFoundPlayerDto(m.PlayerId, m.UserId!, m.Name, m.TokenId)).ToList()
            );

            foreach (var entry in matchedGroup)
            {
                await presenceHub.Clients.Client(entry.ConnectionId).SendAsync("MatchFound", matchEvent, ct);
            }
        }

        var status = new RankedQueueStatusDto(inQueue, queueSize, profile.Mmr, 0, enqueuedAt);
        await presenceHub.Clients.Client(connectionId).SendAsync("QuickMatchQueueStatusUpdated", status, ct);
        return status;
    }

    public async Task<RankedQueueStatusDto> LeaveQuickMatchQueueAsync(string userId, string connectionId, CancellationToken ct = default)
    {
        int queueSize;
        await _quickGate.WaitAsync(ct);
        try
        {
            _quickQueue.RemoveAll(e => string.Equals(e.UserId, userId, StringComparison.Ordinal));
            queueSize = _quickQueue.Count;
        }
        finally
        {
            _quickGate.Release();
        }

        var status = new RankedQueueStatusDto(false, queueSize, 0, 0, null);
        await presenceHub.Clients.Client(connectionId).SendAsync("QuickMatchQueueStatusUpdated", status, ct);
        return status;
    }

    public async Task HandleDisconnectAsync(string connectionId, CancellationToken ct = default)
    {
        await queueStore.RemoveByConnectionIdAsync(connectionId, ct);
        await _quickGate.WaitAsync(ct);
        try
        {
            _quickQueue.RemoveAll(e => string.Equals(e.ConnectionId, connectionId, StringComparison.Ordinal));
        }
        finally
        {
            _quickGate.Release();
        }
    }

    public async Task<int> TryFormMatchesAsync(CancellationToken ct = default)
    {
        await _matchGate.WaitAsync(ct);
        try
        {
            var matchesFormed = 0;
            var now = timeProvider.GetUtcNow().UtcDateTime;

            while (true)
            {
                var queued = await queueStore.ListAllAsync(ct);
                if (queued.Count < RankedPlayersPerMatch) break;

                var sorted = queued.OrderBy(e => e.Mmr).ThenBy(e => e.EnqueuedAtUtc).ToList();
                List<RankedQueueEntry>? bestGroup = null;

                for (var i = 0; i <= sorted.Count - RankedPlayersPerMatch; i++)
                {
                    var window = sorted.GetRange(i, RankedPlayersPerMatch);
                    var spread = window[^1].Mmr - window[0].Mmr;
                    var maxAllowedSpread = window.Max(e => ComputeAllowedMmrSpread(Math.Max(0, (now - e.EnqueuedAtUtc).TotalSeconds)));
                    if (spread <= maxAllowedSpread)
                    {
                        bestGroup = window;
                        break;
                    }
                }

                if (bestGroup is null) break;

                var userIds = bestGroup.Select(e => e.UserId).ToList();
                if (!await queueStore.TryDequeueMatchGroupAsync(userIds, ct))
                    continue;

                var room = roomManager.CreateRankedRoom(
                    bestGroup.Select(e => (e.UserId, e.DisplayName, e.TokenId)).ToList());

                await turnTimers.ScheduleAndBroadcastAsync(room, ct);

                var matchEvent = new MatchFoundEventDto(
                    RoomCode: room.RoomCode,
                    MatchId: room.MatchId,
                    Mode: room.Mode,
                    IsRanked: true,
                    Players: room.Members.Select(m => new MatchFoundPlayerDto(m.PlayerId, m.UserId!, m.Name, m.TokenId)).ToList()
                );

                foreach (var entry in bestGroup)
                {
                    await presenceHub.Clients.Client(entry.ConnectionId).SendAsync("MatchFound", matchEvent, ct);
                }

                matchesFormed++;
            }

            return matchesFormed;
        }
        finally
        {
            _matchGate.Release();
        }
    }
}

public sealed class RankedMatchmakingWorker(
    RankedMatchmakingService matchmaking,
    TimeProvider timeProvider) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await Task.Delay(TimeSpan.FromSeconds(5), timeProvider, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }

            try
            {
                await matchmaking.TryFormMatchesAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch
            {
                // Keep matchmaking loop resilient
            }
        }
    }
}
