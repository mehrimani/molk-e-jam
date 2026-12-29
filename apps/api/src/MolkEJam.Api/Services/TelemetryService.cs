using System.Globalization;
using MolkEJam.Api.Localization;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;

public sealed record HeroAttributeVectorDto(
    int ZoorBazoo,
    int Takht,
    int Kherad,
    int Paydari,
    int Farrah
);

public sealed record HeroTelemetryStatsDto(
    string HeroId,
    string HeroSlug,
    string HeroName,
    string HeroTitle,
    string HeroAssetKey,
    bool IsOwned,
    bool StatsHiddenUntilPurchased,
    int MatchesPlayed,
    int RecentSampleCount,
    int Wins,
    HeroAttributeVectorDto BaseStats,
    HeroAttributeVectorDto TelemetryBonus,
    HeroAttributeVectorDto TotalStats
);

public sealed record HeroStatsResponseDto(
    int WindowSize,
    IReadOnlyList<HeroTelemetryStatsDto> Heroes
);

public sealed record DailyFarrahPointDto(
    string TehranDate,
    int DayIndex,
    string ShortLabel,
    string LabelFa,
    int FarrahXp,
    int MatchesCompleted,
    int Wins,
    bool IsPeak,
    bool IsToday
);

public sealed record WeeklyFarrahAnalyticsDto(
    string WeekStartTehranDate,
    string WeekEndTehranDate,
    int TotalFarrahXp,
    int PreviousWeekFarrahXp,
    double GrowthPercent,
    DailyFarrahPointDto PeakDay,
    IReadOnlyList<DailyFarrahPointDto> Days
);

public sealed record HeroMatchTelemetrySample(
    Guid MatchId,
    bool Won,
    bool Bankrupt,
    int CyclesPlayed,
    int FarrahBadges,
    int HaftKhan,
    int NetWorth,
    int PropertiesOwned,
    int FortressesBuilt,
    int LapCount,
    DateTime RecordedAtUtc
);

public static class TelemetryPolicy
{
    public const int RollingWindowSize = 20;
    public const int MinValidCycles = 4;

    public static string GuestHeroNoticeFa => ApiText.Get("telemetry.guest_hero_notice");

    private static readonly TimeZoneInfo TehranTimeZone = ResolveTehranTimeZone();

    private static readonly (string ShortLabel, string LabelFa)[] PersianWeekDays =
    [
        (ApiText.Get("telemetry.days.sat.short"), ApiText.Get("telemetry.days.sat.full")),
        (ApiText.Get("telemetry.days.sun.short"), ApiText.Get("telemetry.days.sun.full")),
        (ApiText.Get("telemetry.days.mon.short"), ApiText.Get("telemetry.days.mon.full")),
        (ApiText.Get("telemetry.days.tue.short"), ApiText.Get("telemetry.days.tue.full")),
        (ApiText.Get("telemetry.days.wed.short"), ApiText.Get("telemetry.days.wed.full")),
        (ApiText.Get("telemetry.days.thu.short"), ApiText.Get("telemetry.days.thu.full")),
        (ApiText.Get("telemetry.days.fri.short"), ApiText.Get("telemetry.days.fri.full"))
    ];

    private static TimeZoneInfo ResolveTehranTimeZone()
    {
        foreach (var id in new[] { "Asia/Tehran", "Iran Standard Time" })
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (TimeZoneNotFoundException)
            {
            }
            catch (InvalidTimeZoneException)
            {
            }
        }
        return TimeZoneInfo.CreateCustomTimeZone("Asia/Tehran", TimeSpan.FromMinutes(210), "Iran Standard Time", "Iran Standard Time");
    }

    public static DateOnly ToTehranDate(DateTime utcDateTime)
    {
        var utc = DateTime.SpecifyKind(utcDateTime, DateTimeKind.Utc);
        var local = TimeZoneInfo.ConvertTimeFromUtc(utc, TehranTimeZone);
        return DateOnly.FromDateTime(local);
    }

    public static DateOnly GetPersianWeekStart(DateOnly tehranDate)
    {
        var offsetFromSaturday = ((int)tehranDate.DayOfWeek - (int)DayOfWeek.Saturday + 7) % 7;
        return tehranDate.AddDays(-offsetFromSaturday);
    }

    public static (string ShortLabel, string LabelFa) GetPersianDayLabels(int dayIndex) =>
        PersianWeekDays[Math.Clamp(dayIndex, 0, 6)];

    public static HeroAttributeVectorDto GetBaseStats(TokenDef token) =>
        token.BaseStats is not null
            ? new HeroAttributeVectorDto(
                Math.Clamp(token.BaseStats.ZoorBazoo, 50, 100),
                Math.Clamp(token.BaseStats.Takht, 50, 100),
                Math.Clamp(token.BaseStats.Kherad, 50, 100),
                Math.Clamp(token.BaseStats.Paydari, 50, 100),
                Math.Clamp(token.BaseStats.Farrah, 50, 100))
            : new HeroAttributeVectorDto(75, 75, 75, 75, 75);

    public static HeroAttributeVectorDto ComputeBonuses(IReadOnlyList<HeroMatchTelemetrySample> samples)
    {
        if (samples.Count == 0)
            return new HeroAttributeVectorDto(0, 0, 0, 0, 0);

        double zoor = 0, takht = 0, kherad = 0, paydari = 0, farrah = 0;
        foreach (var s in samples)
        {
            zoor += Math.Clamp((s.Won ? 22 : 6) + Math.Min(20, s.HaftKhan * 3) + (s.Bankrupt ? 0 : 8), 0, 50);
            takht += Math.Clamp(Math.Min(20, s.LapCount * 5) + (s.Won ? 18 : 6) + Math.Min(12, s.CyclesPlayed * 2), 0, 50);
            kherad += Math.Clamp(Math.Min(20, s.PropertiesOwned * 4) + Math.Min(15, s.FortressesBuilt * 10) + Math.Min(15, Math.Max(0, s.NetWorth) / 200), 0, 50);
            paydari += Math.Clamp((s.Bankrupt ? 5 : 25) + Math.Min(25, s.CyclesPlayed * 3), 0, 50);
            farrah += Math.Clamp(Math.Min(30, s.FarrahBadges * 12) + (s.Won ? 15 : 5) + (s.HaftKhan >= 4 ? 5 : 0), 0, 50);
        }

        var n = samples.Count;
        return new HeroAttributeVectorDto(
            Math.Clamp((int)Math.Round(zoor / n), 0, 50),
            Math.Clamp((int)Math.Round(takht / n), 0, 50),
            Math.Clamp((int)Math.Round(kherad / n), 0, 50),
            Math.Clamp((int)Math.Round(paydari / n), 0, 50),
            Math.Clamp((int)Math.Round(farrah / n), 0, 50)
        );
    }

    public static int ComputeMatchFarrahXp(bool isWinner, int cyclesPlayed, int farrahBadges) =>
        100 + (isWinner ? 150 : 0) + (cyclesPlayed * 15) + (farrahBadges * 40);
}

public sealed class TelemetryService(AppDbContext db, TimeProvider timeProvider)
{
    public async Task<HeroStatsResponseDto?> GetHeroStatsAsync(string userId, CancellationToken ct = default)
    {
        var profile = await db.PlayerProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId, ct);

        if (profile is null)
            return null;

        var ownedHeroes = JsonStringListHelper.Deserialize(profile.UnlockedHeroesJson)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var storedStats = await db.PlayerHeroStats
            .AsNoTracking()
            .Where(s => s.UserId == userId)
            .ToDictionaryAsync(s => s.HeroId, StringComparer.OrdinalIgnoreCase, ct);

        var heroes = new List<HeroTelemetryStatsDto>(GameDataLoader.Tokens.Count);
        foreach (var token in GameDataLoader.Tokens)
        {
            var baseStats = TelemetryPolicy.GetBaseStats(token);
            var isOwned = !profile.StartersLocked || ownedHeroes.Contains(token.Id);
            var hidden = profile.StartersLocked && !isOwned;

            if (!hidden && storedStats.TryGetValue(token.Id, out var stat))
            {
                var samples = DeserializeSamples(stat.RecentSamplesJson);
                var bonus = new HeroAttributeVectorDto(
                    Math.Clamp(stat.ZoorBazooBonus, 0, 50),
                    Math.Clamp(stat.TakhtBonus, 0, 50),
                    Math.Clamp(stat.KheradBonus, 0, 50),
                    Math.Clamp(stat.PaydariBonus, 0, 50),
                    Math.Clamp(stat.FarrahBonus, 0, 50)
                );
                var total = new HeroAttributeVectorDto(
                    baseStats.ZoorBazoo + bonus.ZoorBazoo,
                    baseStats.Takht + bonus.Takht,
                    baseStats.Kherad + bonus.Kherad,
                    baseStats.Paydari + bonus.Paydari,
                    baseStats.Farrah + bonus.Farrah
                );

                heroes.Add(new HeroTelemetryStatsDto(
                    HeroId: token.Id,
                    HeroSlug: token.HeroId ?? token.Id,
                    HeroName: token.HeroName ?? token.Name,
                    HeroTitle: token.HeroTitle ?? token.Myth,
                    HeroAssetKey: token.HeroAssetKey ?? $"hero_{token.Id}",
                    IsOwned: isOwned,
                    StatsHiddenUntilPurchased: false,
                    MatchesPlayed: stat.MatchesPlayed,
                    RecentSampleCount: samples.Count,
                    Wins: stat.Wins,
                    BaseStats: baseStats,
                    TelemetryBonus: bonus,
                    TotalStats: total
                ));
            }
            else
            {
                var zero = new HeroAttributeVectorDto(0, 0, 0, 0, 0);
                heroes.Add(new HeroTelemetryStatsDto(
                    HeroId: token.Id,
                    HeroSlug: token.HeroId ?? token.Id,
                    HeroName: token.HeroName ?? token.Name,
                    HeroTitle: token.HeroTitle ?? token.Myth,
                    HeroAssetKey: token.HeroAssetKey ?? $"hero_{token.Id}",
                    IsOwned: isOwned,
                    StatsHiddenUntilPurchased: hidden,
                    MatchesPlayed: 0,
                    RecentSampleCount: 0,
                    Wins: 0,
                    BaseStats: baseStats,
                    TelemetryBonus: zero,
                    TotalStats: baseStats
                ));
            }
        }

        return new HeroStatsResponseDto(TelemetryPolicy.RollingWindowSize, heroes);
    }

    public async Task<WeeklyFarrahAnalyticsDto> GetWeeklyFarrahAsync(string userId, CancellationToken ct = default)
    {
        var todayTehran = TelemetryPolicy.ToTehranDate(timeProvider.GetUtcNow().UtcDateTime);
        var weekStart = TelemetryPolicy.GetPersianWeekStart(todayTehran);
        var weekEnd = weekStart.AddDays(6);
        var prevWeekStart = weekStart.AddDays(-7);

        var startStr = prevWeekStart.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var endStr = weekEnd.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

        var metrics = await db.PlayerDailyMetrics
            .AsNoTracking()
            .Where(m => m.UserId == userId && string.Compare(m.TehranDate, startStr) >= 0 && string.Compare(m.TehranDate, endStr) <= 0)
            .ToDictionaryAsync(m => m.TehranDate, StringComparer.Ordinal, ct);

        var previousWeekTotal = 0;
        for (var i = 0; i < 7; i++)
        {
            var key = prevWeekStart.AddDays(i).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            if (metrics.TryGetValue(key, out var m))
                previousWeekTotal += m.FarrahXpEarned;
        }

        var rawDays = new List<(DateOnly Date, int DayIndex, int Xp, int Matches, int Wins)>(7);
        var currentWeekTotal = 0;
        var peakIndex = 0;
        var peakXp = -1;

        for (var i = 0; i < 7; i++)
        {
            var date = weekStart.AddDays(i);
            var key = date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            var xp = metrics.TryGetValue(key, out var m) ? m.FarrahXpEarned : 0;
            var matches = m?.MatchesCompleted ?? 0;
            var wins = m?.Wins ?? 0;
            currentWeekTotal += xp;

            if (xp > peakXp)
            {
                peakXp = xp;
                peakIndex = i;
            }

            rawDays.Add((date, i, xp, matches, wins));
        }

        var days = rawDays.Select(d =>
        {
            var (shortLabel, labelFa) = TelemetryPolicy.GetPersianDayLabels(d.DayIndex);
            return new DailyFarrahPointDto(
                TehranDate: d.Date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                DayIndex: d.DayIndex,
                ShortLabel: shortLabel,
                LabelFa: labelFa,
                FarrahXp: d.Xp,
                MatchesCompleted: d.Matches,
                Wins: d.Wins,
                IsPeak: d.DayIndex == peakIndex,
                IsToday: d.Date == todayTehran
            );
        }).ToList();

        double growthPercent;
        if (previousWeekTotal > 0)
            growthPercent = Math.Round((currentWeekTotal - previousWeekTotal) * 100.0 / previousWeekTotal, 1);
        else if (currentWeekTotal > 0)
            growthPercent = 100.0;
        else
            growthPercent = 0.0;

        return new WeeklyFarrahAnalyticsDto(
            WeekStartTehranDate: weekStart.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            WeekEndTehranDate: weekEnd.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            TotalFarrahXp: currentWeekTotal,
            PreviousWeekFarrahXp: previousWeekTotal,
            GrowthPercent: growthPercent,
            PeakDay: days[peakIndex],
            Days: days
        );
    }

    internal static List<HeroMatchTelemetrySample> DeserializeSamples(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        try
        {
            return JsonSerializer.Deserialize<List<HeroMatchTelemetrySample>>(json) ?? [];
        }
        catch
        {
            return [];
        }
    }
}

public sealed class TelemetrySettlementHook(
    IServiceScopeFactory scopeFactory,
    TimeProvider timeProvider) : IMatchSettlementHook
{
    public async Task OnMatchSettledAsync(MatchSettlementContext context, CancellationToken ct = default)
    {
        var room = context.Room;
        var summary = context.Summary;
        var state = room.State;

        // Anti-farming: only eligible matches (Public, Ranked, Campaign, Live Event) that reached at least Cycle 4
        if (!MatchEligibility.IsEligibleForMetaProgression(room) || summary.CyclesPlayed < MatchEligibility.MinValidCycles || state is null)
            return;

        var nowUtc = timeProvider.GetUtcNow().UtcDateTime;
        var tehranDateStr = TelemetryPolicy.ToTehranDate(nowUtc).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        foreach (var standing in summary.Standings)
        {
            if (string.IsNullOrWhiteSpace(standing.UserId))
                continue;

            var member = room.Members.FirstOrDefault(m => m.PlayerId == standing.PlayerId);
            if (member is null || member.IsAI)
                continue;

            var profile = await db.PlayerProfiles.FirstOrDefaultAsync(p => p.UserId == standing.UserId, ct);
            if (profile is null)
                continue;

            var isWinner = string.Equals(standing.PlayerId, summary.WinnerPlayerId, StringComparison.Ordinal);

            // 1. Update PlayerDailyMetrics (Asia/Tehran date) & PlayerProfile FarrahXp
            var earnedXp = TelemetryPolicy.ComputeMatchFarrahXp(isWinner, summary.CyclesPlayed, standing.FarrahBadges);
            var daily = await db.PlayerDailyMetrics
                .FirstOrDefaultAsync(m => m.UserId == standing.UserId && m.TehranDate == tehranDateStr, ct);

            if (daily is null)
            {
                daily = new PlayerDailyMetricEntity
                {
                    UserId = standing.UserId,
                    TehranDate = tehranDateStr,
                    FarrahXpEarned = earnedXp,
                    MatchesCompleted = 1,
                    Wins = isWinner ? 1 : 0,
                    UpdatedAtUtc = nowUtc
                };
                db.PlayerDailyMetrics.Add(daily);
            }
            else
            {
                daily.FarrahXpEarned += earnedXp;
                daily.MatchesCompleted += 1;
                if (isWinner) daily.Wins += 1;
                daily.UpdatedAtUtc = nowUtc;
            }

            profile.FarrahXp += earnedXp;
            profile.Level = PlayerLevelCurve.ApplyMonotonic(profile.Level, profile.FarrahXp);
            profile.UpdatedAtUtc = nowUtc;

            // 2. Update PlayerHeroStats (skip guest heroes & unowned heroes when starters are locked)
            var ownedHeroes = JsonStringListHelper.Deserialize(profile.UnlockedHeroesJson)
                .ToHashSet(StringComparer.OrdinalIgnoreCase);

            var isGuestOrUnowned = member.IsGuestHero || (profile.StartersLocked && !ownedHeroes.Contains(standing.TokenId));
            if (isGuestOrUnowned)
                continue;

            var playerState = state.Players.FirstOrDefault(p => p.Id == standing.PlayerId);
            var propsOwned = state.Properties.Values.Count(prop => prop.OwnerId == standing.PlayerId);
            var fortresses = state.Properties.Values.Count(prop => prop.OwnerId == standing.PlayerId && prop.Level >= 5);

            var sample = new HeroMatchTelemetrySample(
                MatchId: context.MatchId,
                Won: isWinner,
                Bankrupt: standing.Bankrupt,
                CyclesPlayed: summary.CyclesPlayed,
                FarrahBadges: standing.FarrahBadges,
                HaftKhan: playerState?.HaftKhan ?? 0,
                NetWorth: standing.NetWorth,
                PropertiesOwned: propsOwned,
                FortressesBuilt: fortresses,
                LapCount: playerState?.LapCount ?? 0,
                RecordedAtUtc: nowUtc
            );

            var heroStats = await db.PlayerHeroStats
                .FirstOrDefaultAsync(s => s.UserId == standing.UserId && s.HeroId == standing.TokenId, ct);

            if (heroStats is null)
            {
                var samples = new List<HeroMatchTelemetrySample> { sample };
                var bonus = TelemetryPolicy.ComputeBonuses(samples);
                heroStats = new PlayerHeroStatsEntity
                {
                    UserId = standing.UserId,
                    HeroId = standing.TokenId,
                    MatchesPlayed = 1,
                    Wins = isWinner ? 1 : 0,
                    ZoorBazooBonus = bonus.ZoorBazoo,
                    TakhtBonus = bonus.Takht,
                    KheradBonus = bonus.Kherad,
                    PaydariBonus = bonus.Paydari,
                    FarrahBonus = bonus.Farrah,
                    RecentSamplesJson = JsonSerializer.Serialize(samples),
                    UpdatedAtUtc = nowUtc
                };
                db.PlayerHeroStats.Add(heroStats);
            }
            else
            {
                var samples = TelemetryService.DeserializeSamples(heroStats.RecentSamplesJson);
                if (samples.Any(s => s.MatchId == context.MatchId))
                    continue;

                samples.Add(sample);
                if (samples.Count > TelemetryPolicy.RollingWindowSize)
                    samples.RemoveRange(0, samples.Count - TelemetryPolicy.RollingWindowSize);

                var bonus = TelemetryPolicy.ComputeBonuses(samples);
                heroStats.MatchesPlayed += 1;
                if (isWinner) heroStats.Wins += 1;
                heroStats.ZoorBazooBonus = bonus.ZoorBazoo;
                heroStats.TakhtBonus = bonus.Takht;
                heroStats.KheradBonus = bonus.Kherad;
                heroStats.PaydariBonus = bonus.Paydari;
                heroStats.FarrahBonus = bonus.Farrah;
                heroStats.RecentSamplesJson = JsonSerializer.Serialize(samples);
                heroStats.UpdatedAtUtc = nowUtc;
            }
        }

        await db.SaveChangesAsync(ct);
    }
}
