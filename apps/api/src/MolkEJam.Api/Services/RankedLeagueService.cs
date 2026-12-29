using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;

namespace MolkEJam.Api.Services;

public sealed record LeaderboardEntryDto(
    int Rank,
    string UserId,
    string DisplayName,
    int Mmr,
    string TierNameFa,
    int Wins,
    int MatchesPlayed
);

public sealed record LeaderboardResponseDto(
    string SeasonId,
    IReadOnlyList<LeaderboardEntryDto> Entries,
    string Scope = "global",
    LeaderboardEntryDto? CurrentUserEntry = null
);

public sealed record LeagueStatusDto(
    string UserId,
    string DisplayName,
    int Mmr,
    string TierId,
    string TierNameFa,
    int Division,
    int LpInTier,
    int PointsToNextTier,
    string? NextTierNameFa,
    int ProgressPercent,
    int? Rank,
    int Wins,
    int MatchesPlayed,
    int LeaverStrikes,
    DateTime? QueueBanUntilUtc,
    int QueueBanRemainingSeconds
);

public sealed class RankedLeagueService(
    IServiceScopeFactory scopeFactory,
    ILeaderboardStore leaderboardStore,
    TimeProvider timeProvider,
    IGameCacheService cache)
{
    public const string CurrentSeasonId = "season-7-simurgh";
    public const int LeaverLpPenalty = 35;
    public const int MinMmrFloor = 100;
    private static string LeaderboardCacheKey(string seasonId, int take) => $"lb:top:{seasonId}:{take}";

    public static TimeSpan GetLeaverBanDuration(int strikeCount) => strikeCount switch
    {
        <= 1 => TimeSpan.FromMinutes(5),
        2 => TimeSpan.FromMinutes(15),
        _ => TimeSpan.FromMinutes(60)
    };

    public async Task<string> ResolveActiveSeasonIdAsync(CancellationToken ct = default)
    {
        using var scope = scopeFactory.CreateScope();
        var seasonService = scope.ServiceProvider.GetRequiredService<ISeasonService>();
        var season = await seasonService.EnsureActiveSeasonAsync(ct);
        return season.Id;
    }

    public async Task<LeagueStatusDto?> GetLeagueMeAsync(string userId, CancellationToken ct = default)
    {
        var seasonId = await ResolveActiveSeasonIdAsync(ct);
        await EnsureLeaderboardHydratedAsync(seasonId, ct);

        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var profile = await db.PlayerProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null) return null;

        var tier = LeagueTierCalculator.Compute(profile.Mmr);
        var rank = await leaderboardStore.GetRankAsync(seasonId, userId, ct);
        if (rank is null)
        {
            rank = await db.PlayerProfiles
                .AsNoTracking()
                .CountAsync(p => p.Mmr > profile.Mmr || (p.Mmr == profile.Mmr && p.RankedWins > profile.RankedWins), ct) + 1;
        }
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var remainingSeconds = profile.QueueBanUntilUtc.HasValue && profile.QueueBanUntilUtc.Value > now
            ? (int)Math.Ceiling((profile.QueueBanUntilUtc.Value - now).TotalSeconds)
            : 0;

        return new LeagueStatusDto(
            UserId: profile.UserId,
            DisplayName: profile.DisplayName,
            Mmr: profile.Mmr,
            TierId: tier.TierId,
            TierNameFa: tier.TierNameFa,
            Division: tier.Division,
            LpInTier: tier.LpInTier,
            PointsToNextTier: tier.PointsToNextTier,
            NextTierNameFa: tier.NextTierNameFa,
            ProgressPercent: tier.ProgressPercent,
            Rank: rank,
            Wins: profile.RankedWins,
            MatchesPlayed: profile.RankedMatchesPlayed,
            LeaverStrikes: profile.LeaverStrikes,
            QueueBanUntilUtc: remainingSeconds > 0 ? profile.QueueBanUntilUtc : null,
            QueueBanRemainingSeconds: remainingSeconds
        );
    }

    public Task<LeaderboardResponseDto> GetLeaderboardAsync(int limit, CancellationToken ct) =>
        GetLeaderboardAsync(limit, "global", null, ct);

    public async Task<LeaderboardResponseDto> GetLeaderboardAsync(
        int limit = 50,
        string? scope = "global",
        string? currentUserId = null,
        CancellationToken ct = default)
    {
        var normalizedScope = string.Equals(scope, "friends", StringComparison.OrdinalIgnoreCase)
            ? "friends"
            : "global";
        var seasonId = await ResolveActiveSeasonIdAsync(ct);

        if (normalizedScope == "friends" && !string.IsNullOrWhiteSpace(currentUserId))
        {
            using var dbScope = scopeFactory.CreateScope();
            var db = dbScope.ServiceProvider.GetRequiredService<AppDbContext>();
            var friendIds = await db.Friendships
                .AsNoTracking()
                .Where(f => f.Status == "accepted" && (f.RequesterUserId == currentUserId || f.AddresseeUserId == currentUserId))
                .Select(f => f.RequesterUserId == currentUserId ? f.AddresseeUserId : f.RequesterUserId)
                .ToListAsync(ct);

            var allowedIds = friendIds.Append(currentUserId).Distinct(StringComparer.Ordinal).ToList();
            var profiles = await db.PlayerProfiles
                .AsNoTracking()
                .Where(p => allowedIds.Contains(p.UserId))
                .OrderByDescending(p => p.Mmr)
                .ThenByDescending(p => p.RankedWins)
                .ToListAsync(ct);

            var ranked = profiles.Select((p, i) => new LeaderboardEntryDto(
                Rank: i + 1,
                UserId: p.UserId,
                DisplayName: p.DisplayName,
                Mmr: p.Mmr,
                TierNameFa: LeagueTierCalculator.Compute(p.Mmr).TierNameFa,
                Wins: p.RankedWins,
                MatchesPlayed: p.RankedMatchesPlayed
            )).ToList();

            var take = Math.Clamp(limit, 1, 200);
            var entries = ranked.Take(take).ToList();
            var currentEntry = ranked.FirstOrDefault(e => string.Equals(e.UserId, currentUserId, StringComparison.Ordinal));
            return new LeaderboardResponseDto(seasonId, entries, "friends", currentEntry);
        }

        await EnsureLeaderboardHydratedAsync(seasonId, ct);
        var globalTake = Math.Clamp(limit, 1, 200);
        var globalEntries = await cache.GetOrCreateAsync(
            LeaderboardCacheKey(seasonId, globalTake),
            async token =>
            {
                var top = await leaderboardStore.GetTopAsync(seasonId, globalTake, token);
                return top.Select((r, i) => new LeaderboardEntryDto(
                    Rank: i + 1,
                    UserId: r.UserId,
                    DisplayName: r.DisplayName,
                    Mmr: r.Mmr,
                    TierNameFa: LeagueTierCalculator.Compute(r.Mmr).TierNameFa,
                    Wins: r.Wins,
                    MatchesPlayed: r.MatchesPlayed
                )).ToList();
            },
            l1Ttl: TimeSpan.FromSeconds(15),
            l2Ttl: TimeSpan.FromSeconds(15),
            ct: ct);

        LeaderboardEntryDto? currentUserEntry = null;
        if (!string.IsNullOrWhiteSpace(currentUserId))
        {
            currentUserEntry = globalEntries.FirstOrDefault(e => string.Equals(e.UserId, currentUserId, StringComparison.Ordinal));
            if (currentUserEntry is null)
            {
                using var dbScope = scopeFactory.CreateScope();
                var db = dbScope.ServiceProvider.GetRequiredService<AppDbContext>();
                var profile = await db.PlayerProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == currentUserId, ct);
                if (profile is not null)
                {
                    await leaderboardStore.UpsertScoreAsync(seasonId, new LeaderboardRecord(
                        profile.UserId, profile.DisplayName, profile.Mmr, profile.RankedWins, profile.RankedMatchesPlayed), ct);
                    var myRank = await leaderboardStore.GetRankAsync(seasonId, currentUserId, ct) ?? (globalEntries.Count + 1);
                    currentUserEntry = new LeaderboardEntryDto(
                        Rank: myRank,
                        UserId: profile.UserId,
                        DisplayName: profile.DisplayName,
                        Mmr: profile.Mmr,
                        TierNameFa: LeagueTierCalculator.Compute(profile.Mmr).TierNameFa,
                        Wins: profile.RankedWins,
                        MatchesPlayed: profile.RankedMatchesPlayed);
                }
            }
        }

        return new LeaderboardResponseDto(seasonId, globalEntries, "global", currentUserEntry);
    }

    public async Task<(int Strikes, TimeSpan BanDuration, int NewMmr)> ApplyLeaverPenaltyAsync(string userId, CancellationToken ct = default)
    {
        var seasonId = await ResolveActiveSeasonIdAsync(ct);
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var profile = await db.PlayerProfiles.FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null) return (0, TimeSpan.Zero, 1000);

        var now = timeProvider.GetUtcNow().UtcDateTime;
        profile.LeaverStrikes++;
        var banDuration = GetLeaverBanDuration(profile.LeaverStrikes);
        profile.LastLeaverStrikeAtUtc = now;
        profile.QueueBanUntilUtc = now.Add(banDuration);
        profile.Mmr = Math.Max(MinMmrFloor, profile.Mmr - LeaverLpPenalty);
        profile.UpdatedAtUtc = now;

        await db.SaveChangesAsync(ct);
        await leaderboardStore.UpsertScoreAsync(seasonId, new LeaderboardRecord(
            profile.UserId, profile.DisplayName, profile.Mmr, profile.RankedWins, profile.RankedMatchesPlayed), ct);
        await cache.RemoveAsync(LeaderboardCacheKey(seasonId, 10), ct);
        await cache.RemoveAsync(LeaderboardCacheKey(seasonId, 50), ct);
        await cache.RemoveAsync(LeaderboardCacheKey(seasonId, 100), ct);

        return (profile.LeaverStrikes, banDuration, profile.Mmr);
    }

    public async Task SettleRankedMatchAsync(MatchSettlementContext context, CancellationToken ct = default)
    {
        if (!context.Room.IsRanked) return;

        var standings = context.Summary.Standings;
        var humanUserIds = standings
            .Where(s => !string.IsNullOrWhiteSpace(s.UserId))
            .Select(s => s.UserId!)
            .Distinct(StringComparer.Ordinal)
            .ToList();

        if (humanUserIds.Count < 2) return;

        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var profiles = await db.PlayerProfiles
            .Where(p => humanUserIds.Contains(p.UserId))
            .ToDictionaryAsync(p => p.UserId, StringComparer.Ordinal, ct);

        var mmrSnapshot = profiles.ToDictionary(kv => kv.Key, kv => kv.Value.Mmr, StringComparer.Ordinal);
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var count = standings.Count;

        for (var rankIndex = 0; rankIndex < count; rankIndex++)
        {
            var entry = standings[rankIndex];
            if (string.IsNullOrWhiteSpace(entry.UserId) || !profiles.TryGetValue(entry.UserId, out var profile))
                continue;

            var member = context.Room.Members.FirstOrDefault(m => m.PlayerId == entry.PlayerId);
            var myMmr = mmrSnapshot[profile.UserId];
            var oppMmrs = mmrSnapshot.Where(kv => kv.Key != profile.UserId).Select(kv => kv.Value).ToList();
            var avgOppMmr = oppMmrs.Count > 0 ? oppMmrs.Average() : myMmr;

            // Multi-player FFA Elo: 1st = 1.0, 2nd = 0.667, 3rd = 0.333, 4th = 0.0
            var actualScore = count > 1 ? (count - 1 - rankIndex) / (double)(count - 1) : 1.0;
            var expectedScore = 1.0 / (1.0 + Math.Pow(10.0, (avgOppMmr - myMmr) / 400.0));
            var delta = (int)Math.Round(48.0 * (actualScore - expectedScore));

            if (rankIndex == 0 && delta < 15) delta = 15;
            if (rankIndex == count - 1 && delta > -10) delta = -10;

            var isAbandonedLeaver = member is not null &&
                !member.LeaverPenaltyApplied &&
                (member.Abandoned || member.BotTakeoverActive || (member.ConnectionId is null && member.DisconnectedAtUtc.HasValue));

            if (isAbandonedLeaver && member is not null)
            {
                profile.LeaverStrikes++;
                var banDuration = GetLeaverBanDuration(profile.LeaverStrikes);
                profile.LastLeaverStrikeAtUtc = now;
                profile.QueueBanUntilUtc = now.Add(banDuration);
                delta = Math.Min(delta, 0) - LeaverLpPenalty;
                member.LeaverPenaltyApplied = true;
            }

            profile.Mmr = Math.Max(MinMmrFloor, profile.Mmr + delta);
            profile.RankedMatchesPlayed++;
            if (rankIndex == 0 && !isAbandonedLeaver)
                profile.RankedWins++;
            profile.UpdatedAtUtc = now;
        }

        await db.SaveChangesAsync(ct);

        var seasonId = await ResolveActiveSeasonIdAsync(ct);
        foreach (var profile in profiles.Values)
        {
            await leaderboardStore.UpsertScoreAsync(seasonId, new LeaderboardRecord(
                profile.UserId, profile.DisplayName, profile.Mmr, profile.RankedWins, profile.RankedMatchesPlayed), ct);
        }
        await cache.RemoveAsync(LeaderboardCacheKey(seasonId, 10), ct);
        await cache.RemoveAsync(LeaderboardCacheKey(seasonId, 50), ct);
        await cache.RemoveAsync(LeaderboardCacheKey(seasonId, 100), ct);
    }

    private async Task EnsureLeaderboardHydratedAsync(string seasonId, CancellationToken ct)
    {
        if (!await leaderboardStore.IsEmptyAsync(seasonId, ct)) return;

        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var profiles = await db.PlayerProfiles
            .AsNoTracking()
            .OrderByDescending(p => p.Mmr)
            .Take(200)
            .ToListAsync(ct);

        foreach (var p in profiles)
        {
            await leaderboardStore.UpsertScoreAsync(seasonId, new LeaderboardRecord(
                p.UserId, p.DisplayName, p.Mmr, p.RankedWins, p.RankedMatchesPlayed), ct);
        }
    }
}

public sealed class RankedSettlementHook(RankedLeagueService rankedLeague) : IMatchSettlementHook
{
    public Task OnMatchSettledAsync(MatchSettlementContext context, CancellationToken ct = default) =>
        rankedLeague.SettleRankedMatchAsync(context, ct);
}
