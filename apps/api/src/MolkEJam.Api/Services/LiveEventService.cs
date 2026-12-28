using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;

public sealed record LiveEventMilestoneDef(
    int Index,
    int RequiredPoints,
    string TitleFa,
    string RewardCurrency,
    int RewardAmount,
    string? RewardCosmeticId = null
);

public sealed record LiveEventMilestoneDto(
    int Index,
    int RequiredPoints,
    string TitleFa,
    string RewardCurrency,
    int RewardAmount,
    string? RewardCosmeticId,
    bool Unlocked,
    bool Claimed
);

public sealed record LiveEventActiveDto(
    string Id,
    string TitleFa,
    string SubtitleFa,
    string BannerAssetKey,
    string RecommendedTheme,
    DateTime StartsAtUtc,
    DateTime EndsAtUtc,
    long RemainingSeconds,
    EventModifier Modifier,
    int PointsForParticipation,
    int PointsForVictory,
    int EpicPoints,
    int MaxPoints,
    int MatchesPlayed,
    int MatchesWon,
    IReadOnlyList<LiveEventMilestoneDto> Milestones
);

public sealed record ActiveLiveEventResponse(
    bool Active,
    DateTime ServerNowUtc,
    LiveEventActiveDto? Event
);

public sealed record PlayLiveEventRequest(string? TokenId = null);

public sealed record PlayLiveEventResponse(
    string RoomCode,
    Guid MatchId,
    string EventId,
    string EventTitleFa,
    EventModifier Modifier,
    GameState State
);

public sealed record ClaimEventMilestoneResponse(
    string EventId,
    int MilestoneIndex,
    bool AlreadyClaimed,
    string RewardCurrency,
    int RewardAmount,
    string? RewardCosmeticId,
    int EpicPoints,
    IReadOnlyList<int> ClaimedMilestoneIndices,
    WalletSnapshotDto Wallet
);

public enum LiveEventActionError
{
    None,
    NotFound,
    Inactive,
    UserNotFound,
    InvalidMilestone,
    MilestoneLocked,
    HeroNotOwned
}

public sealed record LiveEventActionResult<T>(
    LiveEventActionError Error,
    string? ErrorMessage,
    T? Value
);

public sealed class LiveEventService(
    AppDbContext db,
    RoomManager roomManager,
    TurnTimerService turnTimers,
    IWalletLedgerService walletLedger,
    TimeProvider timeProvider)
{
    public const int MinimumValidCycle = 4;
    public const string DefaultEventId = "shab-e-div-e-sepid";

    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public async Task EnsureDefaultEventSeededAsync(CancellationToken ct = default)
    {
        var hasAny = await db.LiveEvents.AsNoTracking().AnyAsync(ct);
        if (hasAny) return;

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var defaultModifier = new EventModifier
        {
            EventId = DefaultEventId,
            EventName = "شبِ دیوِ سپید و قلهٔ دماوند",
            DuelStakeMultiplier = 2.0,
            StartingHaftKhan = 2,
            UtilityRentMultiplier = 1.0,
            StartingGoldBonus = 0
        };

        var defaultMilestones = new List<LiveEventMilestoneDef>
        {
            new(0, 500, "نشانِ نخستِ دماوند", WalletCurrencies.TreasuryGold, 300, null),
            new(1, 1500, "جامِ پیروزیِ شب", WalletCurrencies.FarrahGems, 25, null),
            new(2, 3000, "تاجِ فاتحِ دیوِ سپید", WalletCurrencies.TreasuryGold, 800, "event_damavand_crest")
        };

        db.LiveEvents.Add(new LiveEventEntity
        {
            Id = DefaultEventId,
            TitleFa = "شبِ دیوِ سپید و قلهٔ دماوند",
            SubtitleFa = "رَزمِ پهلوانی با ۲ برابر شرط و شروع از خوان دوم هفت‌خوان — نبرد حماسی برای فتح نقاط عطف",
            BannerAssetKey = "tile_37_damavand",
            RecommendedTheme = "atash",
            StartsAtUtc = now.AddDays(-1),
            EndsAtUtc = now.AddDays(6),
            EventModifierJson = JsonSerializer.Serialize(defaultModifier, JsonOpts),
            MilestonesJson = JsonSerializer.Serialize(defaultMilestones, JsonOpts),
            PointsForParticipation = 250,
            PointsForVictory = 500,
            IsEnabled = true
        });

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // Another concurrent request seeded it first
            db.ChangeTracker.Clear();
        }
    }

    public async Task<ActiveLiveEventResponse> GetActiveEventAsync(string userId, CancellationToken ct = default)
    {
        await EnsureDefaultEventSeededAsync(ct);
        var now = timeProvider.GetUtcNow().UtcDateTime;

        var activeEvent = await db.LiveEvents
            .AsNoTracking()
            .Where(e => e.IsEnabled && e.StartsAtUtc <= now && e.EndsAtUtc > now)
            .OrderByDescending(e => e.StartsAtUtc)
            .FirstOrDefaultAsync(ct);

        if (activeEvent is null)
        {
            return new ActiveLiveEventResponse(false, now, null);
        }

        var progress = await db.PlayerEventProgress
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId && p.EventId == activeEvent.Id, ct);

        var epicPoints = progress?.EpicPoints ?? 0;
        var claimedSet = ParseClaimedIndices(progress?.ClaimedMilestonesJson);
        var modifier = ParseModifier(activeEvent);
        var milestoneDefs = ParseMilestones(activeEvent.MilestonesJson);
        var maxPoints = milestoneDefs.Count > 0 ? milestoneDefs.Max(m => m.RequiredPoints) : 3000;

        var milestones = milestoneDefs
            .OrderBy(m => m.Index)
            .Select(m => new LiveEventMilestoneDto(
                Index: m.Index,
                RequiredPoints: m.RequiredPoints,
                TitleFa: m.TitleFa,
                RewardCurrency: m.RewardCurrency,
                RewardAmount: m.RewardAmount,
                RewardCosmeticId: m.RewardCosmeticId,
                Unlocked: epicPoints >= m.RequiredPoints,
                Claimed: claimedSet.Contains(m.Index)
            ))
            .ToList();

        var remainingSeconds = Math.Max(0L, (long)Math.Floor((activeEvent.EndsAtUtc - now).TotalSeconds));

        var dto = new LiveEventActiveDto(
            Id: activeEvent.Id,
            TitleFa: activeEvent.TitleFa,
            SubtitleFa: activeEvent.SubtitleFa,
            BannerAssetKey: activeEvent.BannerAssetKey,
            RecommendedTheme: activeEvent.RecommendedTheme,
            StartsAtUtc: activeEvent.StartsAtUtc,
            EndsAtUtc: activeEvent.EndsAtUtc,
            RemainingSeconds: remainingSeconds,
            Modifier: modifier,
            PointsForParticipation: activeEvent.PointsForParticipation,
            PointsForVictory: activeEvent.PointsForVictory,
            EpicPoints: epicPoints,
            MaxPoints: maxPoints,
            MatchesPlayed: progress?.MatchesPlayed ?? 0,
            MatchesWon: progress?.MatchesWon ?? 0,
            Milestones: milestones
        );

        return new ActiveLiveEventResponse(true, now, dto);
    }

    public async Task<LiveEventActionResult<PlayLiveEventResponse>> PlayEventAsync(
        string userId,
        string eventId,
        string? tokenId,
        CancellationToken ct = default)
    {
        await EnsureDefaultEventSeededAsync(ct);
        var now = timeProvider.GetUtcNow().UtcDateTime;

        var ev = await db.LiveEvents.AsNoTracking().FirstOrDefaultAsync(e => e.Id == eventId, ct);
        if (ev is null)
        {
            return new LiveEventActionResult<PlayLiveEventResponse>(
                LiveEventActionError.NotFound,
                "رویداد حماسی مورد نظر یافت نشد.",
                null);
        }

        if (!ev.IsEnabled || now < ev.StartsAtUtc || now >= ev.EndsAtUtc)
        {
            return new LiveEventActionResult<PlayLiveEventResponse>(
                LiveEventActionError.Inactive,
                "این رویداد حماسی در حال حاضر فعال نیست.",
                null);
        }

        var profile = await db.PlayerProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null)
        {
            return new LiveEventActionResult<PlayLiveEventResponse>(
                LiveEventActionError.UserNotFound,
                "پروفایل پهلوان یافت نشد.",
                null);
        }

        var heroAccess = HeroAccessPolicy.Resolve(profile, tokenId, takenTokens: null, allowGuestFallback: false);
        if (!heroAccess.Allowed)
        {
            return new LiveEventActionResult<PlayLiveEventResponse>(
                LiveEventActionError.HeroNotOwned,
                heroAccess.ErrorMessage ?? HeroAccessPolicy.HeroNotOwnedMessageFa,
                null);
        }

        var chosenToken = heroAccess.TokenId;
        var modifier = ParseModifier(ev);

        var room = await roomManager.CreateEventRoomAsync(ev.Id, modifier, userId, profile.DisplayName, chosenToken);
        await turnTimers.ScheduleAndBroadcastAsync(room, ct);

        return new LiveEventActionResult<PlayLiveEventResponse>(
            LiveEventActionError.None,
            null,
            new PlayLiveEventResponse(
                RoomCode: room.RoomCode,
                MatchId: room.MatchId,
                EventId: ev.Id,
                EventTitleFa: ev.TitleFa,
                Modifier: modifier,
                State: GameStateProjection.ProjectForPlayer(room.State, "p1")!
            ));
    }

    public async Task<LiveEventActionResult<ClaimEventMilestoneResponse>> ClaimMilestoneAsync(
        string userId,
        string eventId,
        int milestoneIndex,
        CancellationToken ct = default)
    {
        await EnsureDefaultEventSeededAsync(ct);

        var ev = await db.LiveEvents.AsNoTracking().FirstOrDefaultAsync(e => e.Id == eventId, ct);
        if (ev is null)
        {
            return new LiveEventActionResult<ClaimEventMilestoneResponse>(
                LiveEventActionError.NotFound,
                "رویداد حماسی مورد نظر یافت نشد.",
                null);
        }

        var milestones = ParseMilestones(ev.MilestonesJson);
        var milestone = milestones.FirstOrDefault(m => m.Index == milestoneIndex);
        if (milestone is null)
        {
            return new LiveEventActionResult<ClaimEventMilestoneResponse>(
                LiveEventActionError.InvalidMilestone,
                "نقطهٔ عطف مورد نظر در این رویداد وجود ندارد.",
                null);
        }

        var progress = await db.PlayerEventProgress
            .FirstOrDefaultAsync(p => p.UserId == userId && p.EventId == eventId, ct);

        var epicPoints = progress?.EpicPoints ?? 0;
        if (epicPoints < milestone.RequiredPoints)
        {
            return new LiveEventActionResult<ClaimEventMilestoneResponse>(
                LiveEventActionError.MilestoneLocked,
                $"برای دریافت این جایزه به {milestone.RequiredPoints} امتیاز حماسی نیاز دارید.",
                null);
        }

        var claimedSet = ParseClaimedIndices(progress!.ClaimedMilestonesJson);
        if (claimedSet.Contains(milestoneIndex))
        {
            var existingWallet = await walletLedger.GetWalletAsync(userId, ct)
                                 ?? new WalletSnapshotDto(userId, 0, 0, 1, timeProvider.GetUtcNow().UtcDateTime);
            return new LiveEventActionResult<ClaimEventMilestoneResponse>(
                LiveEventActionError.None,
                null,
                new ClaimEventMilestoneResponse(
                    EventId: eventId,
                    MilestoneIndex: milestoneIndex,
                    AlreadyClaimed: true,
                    RewardCurrency: milestone.RewardCurrency,
                    RewardAmount: milestone.RewardAmount,
                    RewardCosmeticId: milestone.RewardCosmeticId,
                    EpicPoints: epicPoints,
                    ClaimedMilestoneIndices: claimedSet.OrderBy(i => i).ToList(),
                    Wallet: existingWallet
                ));
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        claimedSet.Add(milestoneIndex);
        progress.ClaimedMilestonesJson = JsonSerializer.Serialize(claimedSet.OrderBy(i => i).ToList(), JsonOpts);
        progress.UpdatedAtUtc = now;

        if (!string.IsNullOrWhiteSpace(milestone.RewardCosmeticId))
        {
            var alreadyOwned = await db.PlayerOwnedCosmetics
                .AnyAsync(c => c.UserId == userId && c.CosmeticId == milestone.RewardCosmeticId, ct);
            if (!alreadyOwned)
            {
                db.PlayerOwnedCosmetics.Add(new PlayerOwnedCosmeticEntity
                {
                    UserId = userId,
                    CosmeticId = milestone.RewardCosmeticId,
                    Category = "event_relic",
                    Rarity = "legendary",
                    AcquiredAtUtc = now,
                    Source = $"liveevent:{eventId}"
                });
            }
        }

        await db.SaveChangesAsync(ct);

        var idempotencyKey = $"liveevent:{eventId}:m{milestoneIndex}:user:{userId}";
        var creditResult = await walletLedger.CreditAsync(
            userId: userId,
            currency: milestone.RewardCurrency,
            amount: milestone.RewardAmount,
            idempotencyKey: idempotencyKey,
            reason: $"جایزه نقطه عطف «{milestone.TitleFa}» در رویداد {ev.TitleFa}",
            referenceId: $"{eventId}:m{milestoneIndex}",
            ct: ct);

        var walletSnapshot = creditResult.Wallet
                             ?? await walletLedger.GetWalletAsync(userId, ct)
                             ?? new WalletSnapshotDto(userId, 0, 0, 1, now);

        return new LiveEventActionResult<ClaimEventMilestoneResponse>(
            LiveEventActionError.None,
            null,
            new ClaimEventMilestoneResponse(
                EventId: eventId,
                MilestoneIndex: milestoneIndex,
                AlreadyClaimed: false,
                RewardCurrency: milestone.RewardCurrency,
                RewardAmount: milestone.RewardAmount,
                RewardCosmeticId: milestone.RewardCosmeticId,
                EpicPoints: epicPoints,
                ClaimedMilestoneIndices: claimedSet.OrderBy(i => i).ToList(),
                Wallet: walletSnapshot
            ));
    }

    public async Task RecordMatchPointsAsync(
        string eventId,
        MatchSummaryDto summary,
        CancellationToken ct = default)
    {
        // Anti-farming rule: matches ending before Cycle 4 award 0 epic event points
        if (summary.CyclesPlayed < MinimumValidCycle)
            return;

        var ev = await db.LiveEvents.AsNoTracking().FirstOrDefaultAsync(e => e.Id == eventId, ct);
        if (ev is null)
            return;

        var now = timeProvider.GetUtcNow().UtcDateTime;

        foreach (var standing in summary.Standings)
        {
            if (string.IsNullOrWhiteSpace(standing.UserId) || standing.BotTakeoverActivated)
                continue;

            var isWinner = string.Equals(standing.PlayerId, summary.WinnerPlayerId, StringComparison.Ordinal);
            var earnedPoints = isWinner ? ev.PointsForVictory : ev.PointsForParticipation;
            if (earnedPoints <= 0) continue;

            var progress = await db.PlayerEventProgress
                .FirstOrDefaultAsync(p => p.UserId == standing.UserId && p.EventId == eventId, ct);

            if (progress is null)
            {
                progress = new PlayerEventProgressEntity
                {
                    UserId = standing.UserId,
                    EventId = eventId,
                    EpicPoints = earnedPoints,
                    MatchesPlayed = 1,
                    MatchesWon = isWinner ? 1 : 0,
                    ClaimedMilestonesJson = "[]",
                    UpdatedAtUtc = now
                };
                db.PlayerEventProgress.Add(progress);
            }
            else
            {
                progress.EpicPoints += earnedPoints;
                progress.MatchesPlayed++;
                if (isWinner) progress.MatchesWon++;
                progress.UpdatedAtUtc = now;
            }
        }

        await db.SaveChangesAsync(ct);
    }

    private static EventModifier ParseModifier(LiveEventEntity ev)
    {
        try
        {
            var mod = JsonSerializer.Deserialize<EventModifier>(ev.EventModifierJson, JsonOpts);
            if (mod is not null)
            {
                mod.EventId ??= ev.Id;
                mod.EventName ??= ev.TitleFa;
                return mod;
            }
        }
        catch
        {
            // Fall through to default modifier
        }

        return new EventModifier
        {
            EventId = ev.Id,
            EventName = ev.TitleFa
        };
    }

    private static List<LiveEventMilestoneDef> ParseMilestones(string json)
    {
        try
        {
            return JsonSerializer.Deserialize<List<LiveEventMilestoneDef>>(json, JsonOpts) ?? [];
        }
        catch
        {
            return [];
        }
    }

    private static HashSet<int> ParseClaimedIndices(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        try
        {
            var list = JsonSerializer.Deserialize<List<int>>(json, JsonOpts);
            return list is not null ? [.. list] : [];
        }
        catch
        {
            return [];
        }
    }

    private static string ResolveHeroToken(PlayerProfileEntity profile, string? requestedTokenId)
    {
        if (!string.IsNullOrWhiteSpace(requestedTokenId) &&
            GameDataLoader.Tokens.Any(t => t.Id == requestedTokenId))
        {
            return requestedTokenId;
        }

        try
        {
            var starters = JsonSerializer.Deserialize<List<string>>(profile.StarterHeroesJson);
            var firstStarter = starters?.FirstOrDefault(id => GameDataLoader.Tokens.Any(t => t.Id == id));
            if (!string.IsNullOrWhiteSpace(firstStarter))
                return firstStarter;
        }
        catch
        {
            // Ignore malformed JSON
        }

        return "rakhsh";
    }
}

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
