using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;

namespace MolkEJam.Api.Services;

public sealed record AchievementsSummaryDto(
    int TotalCount,
    int UnlockedCount,
    int ClaimedCount,
    IReadOnlyList<string> PinnedAchievementIds,
    IReadOnlyList<AchievementItemDto> PinnedAchievements
);

public sealed record TreasurySummaryDto(
    int TotalCount,
    int OwnedCount,
    PlayerLoadoutDto Loadout,
    string EquippedThemeVariant,
    IReadOnlyList<TreasuryItemDto> PinnedRelics
);

public sealed record DashboardSnapshotDto(
    DateTime ServerNowUtc,
    PlayerProfileResponse Profile,
    WalletSnapshotDto Wallet,
    LeagueStatusDto? League,
    IReadOnlyList<LeaderboardEntryDto> LeaderboardTop,
    SeasonOverviewDto? Season,
    DailyQuestsResponse? DailyQuests,
    AchievementsSummaryDto? AchievementsSummary,
    ChestOverviewDto Chests,
    ActiveLiveEventResponse ActiveEvent,
    CampaignOverviewDto Campaign,
    HeroStatsResponseDto? HeroStats,
    WeeklyFarrahAnalyticsDto WeeklyFarrah,
    TreasurySummaryDto? TreasurySummary,
    int UnreadNotificationCount
);

public interface IDashboardService
{
    Task<DashboardSnapshotDto?> GetSnapshotAsync(string userId, CancellationToken ct = default);
}

public sealed class DashboardService(
    AppDbContext db,
    AuthService authService,
    IWalletLedgerService walletLedger,
    RankedLeagueService rankedLeague,
    ISeasonService seasonService,
    IQuestsAndAchievementsService questsAndAchievements,
    IChestService chestService,
    LiveEventService liveEventService,
    CampaignService campaignService,
    TelemetryService telemetryService,
    ITreasuryService treasuryService,
    TimeProvider timeProvider) : IDashboardService
{
    public const int DefaultLeaderboardTopCount = 10;

    public async Task<DashboardSnapshotDto?> GetSnapshotAsync(string userId, CancellationToken ct = default)
    {
        var profile = await authService.GetProfileAsync(userId, ct);
        if (profile is null)
            return null;

        var wallet = await walletLedger.GetWalletAsync(userId, ct)
            ?? new WalletSnapshotDto(userId, profile.TreasuryGold, profile.FarrahGems, 0, timeProvider.GetUtcNow().UtcDateTime);

        var league = await rankedLeague.GetLeagueMeAsync(userId, ct);
        var leaderboard = await rankedLeague.GetLeaderboardAsync(DefaultLeaderboardTopCount, "global", userId, ct);
        var season = await seasonService.GetCurrentSeasonAsync(userId, ct);
        var dailyQuests = await questsAndAchievements.GetDailyQuestsAsync(userId, ct);

        AchievementsSummaryDto? achievementsSummary = null;
        var achievements = await questsAndAchievements.GetAchievementsAsync(userId, ct);
        if (achievements is not null)
        {
            var pinnedLookup = achievements.Achievements
                .Where(a => a.IsPinned)
                .ToDictionary(a => a.Id, StringComparer.Ordinal);
            var pinnedItems = achievements.PinnedAchievementIds
                .Select(id => pinnedLookup.TryGetValue(id, out var item) ? item : null)
                .Where(item => item is not null)
                .Cast<AchievementItemDto>()
                .ToList();

            achievementsSummary = new AchievementsSummaryDto(
                TotalCount: achievements.TotalCount,
                UnlockedCount: achievements.UnlockedCount,
                ClaimedCount: achievements.ClaimedCount,
                PinnedAchievementIds: achievements.PinnedAchievementIds,
                PinnedAchievements: pinnedItems);
        }

        var chests = await chestService.GetOverviewAsync(userId, ct);
        var activeEvent = await liveEventService.GetActiveEventAsync(userId, ct);
        var campaign = await campaignService.GetOverviewAsync(userId, ct);
        var heroStats = await telemetryService.GetHeroStatsAsync(userId, ct);
        var weeklyFarrah = await telemetryService.GetWeeklyFarrahAsync(userId, ct);

        TreasurySummaryDto? treasurySummary = null;
        var treasury = await treasuryService.GetTreasuryAsync(userId, ct);
        if (treasury is not null)
        {
            var itemById = treasury.Items.ToDictionary(i => i.Id, StringComparer.Ordinal);
            var themeVariant = itemById.TryGetValue(treasury.Loadout.EquippedThemeId, out var themeItem) &&
                               string.Equals(themeItem.ThemeVariant, "atash", StringComparison.OrdinalIgnoreCase)
                ? "atash"
                : "lapis";

            var pinnedRelics = treasury.Loadout.PinnedRelicIds
                .Select(id => itemById.TryGetValue(id, out var item) ? item : null)
                .Where(item => item is not null)
                .Cast<TreasuryItemDto>()
                .ToList();

            treasurySummary = new TreasurySummaryDto(
                TotalCount: treasury.TotalCount,
                OwnedCount: treasury.OwnedCount,
                Loadout: treasury.Loadout,
                EquippedThemeVariant: themeVariant,
                PinnedRelics: pinnedRelics);
        }

        var unreadNotificationCount = await db.Notifications
            .AsNoTracking()
            .CountAsync(n => n.UserId == userId && !n.IsRead, ct);

        return new DashboardSnapshotDto(
            ServerNowUtc: timeProvider.GetUtcNow().UtcDateTime,
            Profile: profile,
            Wallet: wallet,
            League: league,
            LeaderboardTop: leaderboard.Entries,
            Season: season,
            DailyQuests: dailyQuests,
            AchievementsSummary: achievementsSummary,
            Chests: chests,
            ActiveEvent: activeEvent,
            Campaign: campaign,
            HeroStats: heroStats,
            WeeklyFarrah: weeklyFarrah,
            TreasurySummary: treasurySummary,
            UnreadNotificationCount: unreadNotificationCount);
    }
}
