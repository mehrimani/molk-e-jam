using System.Text.Json;
using MolkEJam.Api.Localization;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;

namespace MolkEJam.Api.Services;


public sealed partial class SeasonService
{
    public async Task<bool> RolloverIfEndedAsync(CancellationToken ct = default)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var candidate = await db.Seasons
            .AsNoTracking()
            .OrderByDescending(s => s.SeasonNumber)
            .FirstOrDefaultAsync(s => s.IsActive, ct);

        if (candidate is null || now < candidate.EndsAtUtc)
            return false;

        await RolloverGate.WaitAsync(ct);
        try
        {
            var ending = await db.Seasons
                .OrderByDescending(s => s.SeasonNumber)
                .FirstOrDefaultAsync(s => s.IsActive, ct);

            if (ending is null || ending.RolledOverAtUtc.HasValue || now < ending.EndsAtUtc)
                return false;

            var profiles = await db.PlayerProfiles.ToListAsync(ct);
            var progressByUser = await db.PlayerSeasonProgress
                .Where(p => p.SeasonId == ending.Id)
                .ToDictionaryAsync(p => p.UserId, StringComparer.Ordinal, ct);

            var nextNumber = ending.SeasonNumber + 1;
            var nextMeta = SeasonCatalog.GetSeasonMetadata(nextNumber);

            foreach (var profile in profiles)
            {
                progressByUser.TryGetValue(profile.UserId, out var progress);
                if (progress is null)
                {
                    var currentTierInfo = LeagueTierCalculator.Compute(profile.Mmr);
                    progress = new PlayerSeasonProgressEntity
                    {
                        UserId = profile.UserId,
                        SeasonId = ending.Id,
                        SeasonXp = 0,
                        CurrentTier = 0,
                        PeakMmr = profile.Mmr,
                        PeakLeagueTierId = currentTierInfo.TierId,
                        PeakLeagueTierNameFa = currentTierInfo.TierNameFa,
                        UpdatedAtUtc = now
                    };
                    db.PlayerSeasonProgress.Add(progress);
                    progressByUser[profile.UserId] = progress;
                }

                var peakMmr = Math.Max(progress.PeakMmr, profile.Mmr);
                var peakReward = SeasonCatalog.GetSeasonEndReward(peakMmr);
                progress.PeakMmr = peakMmr;
                progress.PeakLeagueTierId = peakReward.LeagueTierId;
                progress.PeakLeagueTierNameFa = peakReward.LeagueTierNameFa;

                if (!progress.SeasonEndRewardSent)
                {
                    if (peakReward.TreasuryGold > 0)
                    {
                        await walletLedger.CreditAsync(
                            profile.UserId,
                            WalletCurrencies.TreasuryGold,
                            peakReward.TreasuryGold,
                            idempotencyKey: $"season-end:{ending.Id}:{profile.UserId}:gold",
                            reason: ApiText.Format("season.reward_reason_end", ending.TitleFa, peakReward.LeagueTierNameFa),
                            referenceId: ending.Id,
                            ct: ct);
                    }

                    if (peakReward.FarrahGems > 0)
                    {
                        await walletLedger.CreditAsync(
                            profile.UserId,
                            WalletCurrencies.FarrahGems,
                            peakReward.FarrahGems,
                            idempotencyKey: $"season-end:{ending.Id}:{profile.UserId}:gems",
                            reason: ApiText.Format("season.reward_reason_end", ending.TitleFa, peakReward.LeagueTierNameFa),
                            referenceId: ending.Id,
                            ct: ct);
                    }

                    var oldMmr = profile.Mmr;
                    var newMmr = SeasonCatalog.ComputeSoftResetMmr(oldMmr);

                    var payload = JsonSerializer.Serialize(new
                    {
                        seasonId = ending.Id,
                        seasonNumber = ending.SeasonNumber,
                        peakMmr,
                        peakLeagueTierId = peakReward.LeagueTierId,
                        peakLeagueTierNameFa = peakReward.LeagueTierNameFa,
                        seasonPassTier = progress.CurrentTier,
                        rewardGold = peakReward.TreasuryGold,
                        rewardGems = peakReward.FarrahGems,
                        oldMmr,
                        newMmr
                    }, JsonOpts);

                    await notificationService.SendAsync(
                        profile.UserId,
                        "season_reward",
                        ApiText.Format("season.notif_end_title", ending.TitleFa, ending.SubtitleFa),
                        ApiText.Format("season.notif_end_body", peakReward.LeagueTierNameFa, peakReward.TreasuryGold, peakReward.FarrahGems),
                        payload,
                        ct);

                    // Reload tracked entities after wallet ledger mutations
                    var trackedProfile = await db.PlayerProfiles.FirstAsync(p => p.UserId == profile.UserId, ct);
                    trackedProfile.Mmr = newMmr;
                    trackedProfile.UpdatedAtUtc = now;

                    var trackedProgress = await db.PlayerSeasonProgress
                        .FirstOrDefaultAsync(p => p.UserId == profile.UserId && p.SeasonId == ending.Id, ct);
                    if (trackedProgress is not null)
                    {
                        trackedProgress.PeakMmr = peakMmr;
                        trackedProgress.PeakLeagueTierId = peakReward.LeagueTierId;
                        trackedProgress.PeakLeagueTierNameFa = peakReward.LeagueTierNameFa;
                        trackedProgress.SeasonEndRewardSent = true;
                        trackedProgress.UpdatedAtUtc = now;
                    }

                    await leaderboardStore.UpsertScoreAsync(nextMeta.Id, new LeaderboardRecord(
                        trackedProfile.UserId, trackedProfile.DisplayName, trackedProfile.Mmr,
                        trackedProfile.RankedWins, trackedProfile.RankedMatchesPlayed), ct);
                    await leaderboardStore.UpsertScoreAsync(RankedLeagueService.CurrentSeasonId, new LeaderboardRecord(
                        trackedProfile.UserId, trackedProfile.DisplayName, trackedProfile.Mmr,
                        trackedProfile.RankedWins, trackedProfile.RankedMatchesPlayed), ct);
                }
            }

            var trackedEnding = await db.Seasons.FirstAsync(s => s.Id == ending.Id, ct);
            trackedEnding.IsActive = false;
            trackedEnding.RolledOverAtUtc = now;

            var nextExists = await db.Seasons.AnyAsync(s => s.Id == nextMeta.Id, ct);
            if (!nextExists)
            {
                db.Seasons.Add(new SeasonEntity
                {
                    Id = nextMeta.Id,
                    SeasonNumber = nextMeta.SeasonNumber,
                    TitleFa = nextMeta.TitleFa,
                    SubtitleFa = nextMeta.SubtitleFa,
                    BannerAssetKey = nextMeta.BannerAssetKey,
                    StartsAtUtc = now,
                    EndsAtUtc = now.AddDays(SeasonCatalog.DurationDays),
                    TotalTiers = SeasonCatalog.TotalTiers,
                    XpPerTier = SeasonCatalog.XpPerTier,
                    RoyalPassGemCost = SeasonCatalog.RoyalPassGemCost,
                    IsActive = true,
                    RolledOverAtUtc = null
                });
            }

            await db.SaveChangesAsync(ct);
            await cache.RemoveAsync(ActiveSeasonCacheKey, ct);
            return true;
        }
        finally
        {
            RolloverGate.Release();
        }
    }

}
