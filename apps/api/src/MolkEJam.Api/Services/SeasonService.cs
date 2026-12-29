using System.Text.Json;
using MolkEJam.Api.Localization;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;

namespace MolkEJam.Api.Services;


public sealed partial class SeasonService(
    AppDbContext db,
    IWalletLedgerService walletLedger,
    ITreasuryService treasuryService,
    INotificationService notificationService,
    ILeaderboardStore leaderboardStore,
    TimeProvider timeProvider,
    IGameCacheService cache) : ISeasonService
{
    public const int MinimumValidCycle = 4;
    public const int WinnerMatchXp = 600;
    public const int ParticipantMatchXp = 300;
    public const string ActiveSeasonCacheKey = "season:active";

    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);
    private static readonly SemaphoreSlim RolloverGate = new(1, 1);

    public async Task<SeasonEntity> EnsureActiveSeasonAsync(CancellationToken ct = default)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var cached = await cache.GetOrCreateAsync(
            ActiveSeasonCacheKey,
            async token =>
            {
                await RolloverIfEndedAsync(token);
                var found = await db.Seasons
                    .AsNoTracking()
                    .OrderByDescending(s => s.SeasonNumber)
                    .FirstOrDefaultAsync(s => s.IsActive, token);
                return found!;
            },
            l1Ttl: TimeSpan.FromMinutes(2),
            l2Ttl: TimeSpan.FromMinutes(10),
            ct: ct);

        if (cached is not null && cached.IsActive && cached.EndsAtUtc > now)
            return cached;

        await cache.RemoveAsync(ActiveSeasonCacheKey, ct);
        await RolloverIfEndedAsync(ct);

        var active = await db.Seasons
            .AsNoTracking()
            .OrderByDescending(s => s.SeasonNumber)
            .FirstOrDefaultAsync(s => s.IsActive, ct);

        if (active is not null)
            return active;

        await RolloverGate.WaitAsync(ct);
        try
        {
            active = await db.Seasons
                .OrderByDescending(s => s.SeasonNumber)
                .FirstOrDefaultAsync(s => s.IsActive, ct);
            if (active is not null)
                return active;

            var seedNow = timeProvider.GetUtcNow().UtcDateTime;
            var meta = SeasonCatalog.GetSeasonMetadata(SeasonCatalog.DefaultSeasonNumber);
            var seeded = new SeasonEntity
            {
                Id = meta.Id,
                SeasonNumber = meta.SeasonNumber,
                TitleFa = meta.TitleFa,
                SubtitleFa = meta.SubtitleFa,
                BannerAssetKey = meta.BannerAssetKey,
                StartsAtUtc = seedNow,
                EndsAtUtc = seedNow.AddDays(SeasonCatalog.DurationDays),
                TotalTiers = SeasonCatalog.TotalTiers,
                XpPerTier = SeasonCatalog.XpPerTier,
                RoyalPassGemCost = SeasonCatalog.RoyalPassGemCost,
                IsActive = true,
                RolledOverAtUtc = null
            };
            db.Seasons.Add(seeded);
            try
            {
                await db.SaveChangesAsync(ct);
                await cache.RemoveAsync(ActiveSeasonCacheKey, ct);
                return seeded;
            }
            catch (DbUpdateException)
            {
                db.ChangeTracker.Clear();
                return await db.Seasons
                    .OrderByDescending(s => s.SeasonNumber)
                    .FirstAsync(s => s.IsActive, ct);
            }
        }
        finally
        {
            RolloverGate.Release();
        }
    }


    public async Task<SeasonOverviewDto?> GetCurrentSeasonAsync(string userId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId)) return null;

        var profile = await db.PlayerProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null) return null;

        var season = await EnsureActiveSeasonAsync(ct);
        var progress = await EnsurePlayerProgressAsync(userId, season, profile.Mmr, ct);
        return MapOverview(season, progress, timeProvider.GetUtcNow().UtcDateTime);
    }

    public async Task AddSeasonXpAsync(string userId, int xpAmount, string source, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId) || xpAmount <= 0)
            return;

        var profile = await db.PlayerProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null)
            return;

        var season = await EnsureActiveSeasonAsync(ct);
        var progress = await EnsurePlayerProgressAsync(userId, season, profile.Mmr, ct);

        var now = timeProvider.GetUtcNow().UtcDateTime;
        progress.SeasonXp = Math.Min(SeasonCatalog.MaxSeasonXp, progress.SeasonXp + xpAmount);
        progress.CurrentTier = Math.Min(season.TotalTiers, progress.SeasonXp / Math.Max(1, season.XpPerTier));
        UpdatePeakMmr(progress, profile.Mmr);
        progress.UpdatedAtUtc = now;

        await db.SaveChangesAsync(ct);
    }

    public async Task RecordMatchSeasonXpAsync(MatchSettlementContext context, CancellationToken ct = default)
    {
        // Anti-farming rule: only eligible matches (Public, Ranked, Campaign, Live Event) with Cycle >= 4
        if (!MatchEligibility.IsEligibleForMetaProgression(context.Room) || context.Summary.CyclesPlayed < MatchEligibility.MinValidCycles)
            return;

        var season = await EnsureActiveSeasonAsync(ct);
        var now = timeProvider.GetUtcNow().UtcDateTime;

        foreach (var standing in context.Summary.Standings)
        {
            if (string.IsNullOrWhiteSpace(standing.UserId) || standing.BotTakeoverActivated)
                continue;

            var profile = await db.PlayerProfiles.AsNoTracking()
                .FirstOrDefaultAsync(p => p.UserId == standing.UserId, ct);
            if (profile is null) continue;

            var isWinner = string.Equals(standing.PlayerId, context.Summary.WinnerPlayerId, StringComparison.Ordinal);
            var xp = isWinner ? WinnerMatchXp : ParticipantMatchXp;

            var progress = await EnsurePlayerProgressAsync(standing.UserId, season, profile.Mmr, ct);
            progress.SeasonXp = Math.Min(SeasonCatalog.MaxSeasonXp, progress.SeasonXp + xp);
            progress.CurrentTier = Math.Min(season.TotalTiers, progress.SeasonXp / Math.Max(1, season.XpPerTier));
            UpdatePeakMmr(progress, profile.Mmr);
            progress.UpdatedAtUtc = now;
        }

        await db.SaveChangesAsync(ct);
    }

    public async Task<SeasonActionResult<ClaimSeasonTierResponse>> ClaimTierRewardAsync(
        string userId,
        int tier,
        string? track,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return Fail<ClaimSeasonTierResponse>(SeasonActionError.UserNotFound, "user_not_found", ApiText.Get("season.user_not_found"));

        if (tier < 1 || tier > SeasonCatalog.TotalTiers)
            return Fail<ClaimSeasonTierResponse>(SeasonActionError.InvalidInput, "invalid_tier", ApiText.Get("season.invalid_tier"));

        var normalizedTrack = SeasonTracks.Normalize(track);
        if (normalizedTrack is null)
            return Fail<ClaimSeasonTierResponse>(SeasonActionError.InvalidInput, "invalid_track", ApiText.Get("season.invalid_track"));

        var profile = await db.PlayerProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null)
            return Fail<ClaimSeasonTierResponse>(SeasonActionError.UserNotFound, "user_not_found", ApiText.Get("season.profile_not_found"));

        var season = await EnsureActiveSeasonAsync(ct);
        var progress = await EnsurePlayerProgressAsync(userId, season, profile.Mmr, ct);

        if (progress.CurrentTier < tier)
            return Fail<ClaimSeasonTierResponse>(SeasonActionError.TierLocked, "tier_locked", ApiText.Format("season.tier_locked", tier));

        if (normalizedTrack == SeasonTracks.Royal && !progress.RoyalPassUnlocked)
            return Fail<ClaimSeasonTierResponse>(SeasonActionError.RoyalPassRequired, "royal_pass_required", ApiText.Get("season.royal_pass_required"));

        var tierDef = SeasonCatalog.Tiers[tier - 1];
        var rewardDef = normalizedTrack == SeasonTracks.Free ? tierDef.FreeReward : tierDef.RoyalReward;

        var claimedFree = ParseClaimedSet(progress.ClaimedFreeTiersJson);
        var claimedRoyal = ParseClaimedSet(progress.ClaimedRoyalTiersJson);
        var targetSet = normalizedTrack == SeasonTracks.Free ? claimedFree : claimedRoyal;

        var now = timeProvider.GetUtcNow().UtcDateTime;
        if (targetSet.Contains(tier))
        {
            var currentWallet = await walletLedger.GetWalletAsync(userId, ct);
            var currentOverview = MapOverview(season, progress, now);
            return Ok(new ClaimSeasonTierResponse(
                SeasonId: season.Id,
                Tier: tier,
                Track: normalizedTrack,
                AlreadyClaimed: true,
                Reward: new SeasonRewardDto(rewardDef.Type, rewardDef.Amount, rewardDef.CosmeticId, rewardDef.LabelFa, Claimed: true, CanClaim: false),
                Wallet: currentWallet,
                Season: currentOverview));
        }

        WalletSnapshotDto? updatedWallet = null;
        if (rewardDef.Type == SeasonRewardTypes.TreasuryGold)
        {
            var credit = await walletLedger.CreditAsync(
                userId,
                WalletCurrencies.TreasuryGold,
                rewardDef.Amount,
                idempotencyKey: $"season:{season.Id}:t{tier}:{normalizedTrack}:{userId}",
                reason: ApiText.Format("season.tier_reward_reason", tier, ApiText.Get(normalizedTrack == SeasonTracks.Royal ? "season.track_royal" : "season.track_free")),
                referenceId: $"{season.Id}:t{tier}:{normalizedTrack}",
                ct: ct);
            if (credit.Error != WalletMutationError.None)
                return Fail<ClaimSeasonTierResponse>(SeasonActionError.Conflict, "wallet_credit_failed", credit.ErrorMessage ?? ApiText.Get("season.gold_credit_failed"));
            updatedWallet = credit.Wallet;
        }
        else if (rewardDef.Type == SeasonRewardTypes.FarrahGems)
        {
            var credit = await walletLedger.CreditAsync(
                userId,
                WalletCurrencies.FarrahGems,
                rewardDef.Amount,
                idempotencyKey: $"season:{season.Id}:t{tier}:{normalizedTrack}:{userId}",
                reason: ApiText.Format("season.tier_reward_reason", tier, ApiText.Get(normalizedTrack == SeasonTracks.Royal ? "season.track_royal" : "season.track_free")),
                referenceId: $"{season.Id}:t{tier}:{normalizedTrack}",
                ct: ct);
            if (credit.Error != WalletMutationError.None)
                return Fail<ClaimSeasonTierResponse>(SeasonActionError.Conflict, "wallet_credit_failed", credit.ErrorMessage ?? ApiText.Get("season.gems_credit_failed"));
            updatedWallet = credit.Wallet;
        }
        else if (rewardDef.Type == SeasonRewardTypes.Cosmetic && !string.IsNullOrWhiteSpace(rewardDef.CosmeticId))
        {
            var grant = await treasuryService.GrantCosmeticAsync(
                userId,
                rewardDef.CosmeticId,
                source: $"season:{season.Id}:t{tier}:{normalizedTrack}",
                ct: ct);
            if (!grant.Success)
                return Fail<ClaimSeasonTierResponse>(SeasonActionError.Conflict, grant.ErrorCode ?? "cosmetic_grant_failed", grant.ErrorMessage ?? ApiText.Get("season.cosmetic_grant_failed"));
            updatedWallet = await walletLedger.GetWalletAsync(userId, ct);
        }

        // Reload tracked progress after wallet/treasury mutations
        var trackedProgress = await db.PlayerSeasonProgress
            .FirstAsync(p => p.UserId == userId && p.SeasonId == season.Id, ct);

        if (normalizedTrack == SeasonTracks.Free)
        {
            var set = ParseClaimedSet(trackedProgress.ClaimedFreeTiersJson);
            set.Add(tier);
            trackedProgress.ClaimedFreeTiersJson = JsonSerializer.Serialize(set.OrderBy(x => x).ToList(), JsonOpts);
        }
        else
        {
            var set = ParseClaimedSet(trackedProgress.ClaimedRoyalTiersJson);
            set.Add(tier);
            trackedProgress.ClaimedRoyalTiersJson = JsonSerializer.Serialize(set.OrderBy(x => x).ToList(), JsonOpts);
        }

        trackedProgress.UpdatedAtUtc = now;
        await db.SaveChangesAsync(ct);

        var overview = MapOverview(season, trackedProgress, now);
        return Ok(new ClaimSeasonTierResponse(
            SeasonId: season.Id,
            Tier: tier,
            Track: normalizedTrack,
            AlreadyClaimed: false,
            Reward: new SeasonRewardDto(rewardDef.Type, rewardDef.Amount, rewardDef.CosmeticId, rewardDef.LabelFa, Claimed: true, CanClaim: false),
            Wallet: updatedWallet ?? await walletLedger.GetWalletAsync(userId, ct),
            Season: overview));
    }

    public async Task<SeasonActionResult<UnlockRoyalPassResponse>> UnlockRoyalPassAsync(
        string userId,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return Fail<UnlockRoyalPassResponse>(SeasonActionError.UserNotFound, "user_not_found", ApiText.Get("season.user_not_found"));

        var profile = await db.PlayerProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null)
            return Fail<UnlockRoyalPassResponse>(SeasonActionError.UserNotFound, "user_not_found", ApiText.Get("season.profile_not_found"));

        var season = await EnsureActiveSeasonAsync(ct);
        var progress = await EnsurePlayerProgressAsync(userId, season, profile.Mmr, ct);
        var now = timeProvider.GetUtcNow().UtcDateTime;

        if (progress.RoyalPassUnlocked)
        {
            var currentWallet = await walletLedger.GetWalletAsync(userId, ct)
                                ?? new WalletSnapshotDto(userId, 0, 0, 1, now);
            return Ok(new UnlockRoyalPassResponse(
                SeasonId: season.Id,
                AlreadyUnlocked: true,
                GemsSpent: 0,
                Wallet: currentWallet,
                Season: MapOverview(season, progress, now)));
        }

        var debit = await walletLedger.DebitAsync(
            userId,
            WalletCurrencies.FarrahGems,
            season.RoyalPassGemCost,
            idempotencyKey: $"season:{season.Id}:royal-pass:{userId}",
            reason: ApiText.Format("season.royal_unlock_reason", season.TitleFa, season.SubtitleFa),
            referenceId: season.Id,
            ct: ct);

        if (debit.Error == WalletMutationError.InsufficientBalance)
            return Fail<UnlockRoyalPassResponse>(SeasonActionError.InsufficientGems, "insufficient_gems", debit.ErrorMessage ?? ApiText.Get("season.insufficient_gems_royal"));

        if (debit.Error != WalletMutationError.None || debit.Wallet is null)
            return Fail<UnlockRoyalPassResponse>(SeasonActionError.Conflict, "wallet_debit_failed", debit.ErrorMessage ?? ApiText.Get("season.gem_debit_failed"));

        var trackedProgress = await db.PlayerSeasonProgress
            .FirstAsync(p => p.UserId == userId && p.SeasonId == season.Id, ct);
        trackedProgress.RoyalPassUnlocked = true;
        trackedProgress.RoyalPassUnlockedAtUtc = now;
        trackedProgress.UpdatedAtUtc = now;
        await db.SaveChangesAsync(ct);

        return Ok(new UnlockRoyalPassResponse(
            SeasonId: season.Id,
            AlreadyUnlocked: false,
            GemsSpent: season.RoyalPassGemCost,
            Wallet: debit.Wallet,
            Season: MapOverview(season, trackedProgress, now)));
    }

    public async Task<bool> UnlockRoyalPassFromIapAsync(
        string userId,
        string externalReceiptId,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId)) return false;
        var profile = await db.PlayerProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null) return false;

        var season = await EnsureActiveSeasonAsync(ct);
        var progress = await EnsurePlayerProgressAsync(userId, season, profile.Mmr, ct);
        if (progress.RoyalPassUnlocked)
            return true;

        progress.RoyalPassUnlocked = true;
        progress.UpdatedAtUtc = timeProvider.GetUtcNow().UtcDateTime;
        await db.SaveChangesAsync(ct);
        return true;
    }

    private async Task<PlayerSeasonProgressEntity> EnsurePlayerProgressAsync(
        string userId,
        SeasonEntity season,
        int currentMmr,
        CancellationToken ct)
    {
        var progress = await db.PlayerSeasonProgress
            .FirstOrDefaultAsync(p => p.UserId == userId && p.SeasonId == season.Id, ct);

        var now = timeProvider.GetUtcNow().UtcDateTime;
        if (progress is null)
        {
            var tierInfo = LeagueTierCalculator.Compute(currentMmr);
            progress = new PlayerSeasonProgressEntity
            {
                UserId = userId,
                SeasonId = season.Id,
                SeasonXp = 0,
                CurrentTier = 0,
                RoyalPassUnlocked = false,
                ClaimedFreeTiersJson = "[]",
                ClaimedRoyalTiersJson = "[]",
                PeakMmr = currentMmr,
                PeakLeagueTierId = tierInfo.TierId,
                PeakLeagueTierNameFa = tierInfo.TierNameFa,
                SeasonEndRewardSent = false,
                UpdatedAtUtc = now
            };
            db.PlayerSeasonProgress.Add(progress);
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException)
            {
                db.ChangeTracker.Clear();
                progress = await db.PlayerSeasonProgress
                    .FirstAsync(p => p.UserId == userId && p.SeasonId == season.Id, ct);
            }
        }
        else if (currentMmr > progress.PeakMmr)
        {
            UpdatePeakMmr(progress, currentMmr);
            progress.UpdatedAtUtc = now;
            await db.SaveChangesAsync(ct);
        }

        return progress;
    }

    private static void UpdatePeakMmr(PlayerSeasonProgressEntity progress, int currentMmr)
    {
        if (currentMmr > progress.PeakMmr)
        {
            progress.PeakMmr = currentMmr;
            var tierInfo = LeagueTierCalculator.Compute(currentMmr);
            progress.PeakLeagueTierId = tierInfo.TierId;
            progress.PeakLeagueTierNameFa = tierInfo.TierNameFa;
        }
    }

    private static SeasonOverviewDto MapOverview(SeasonEntity season, PlayerSeasonProgressEntity progress, DateTime nowUtc)
    {
        var claimedFree = ParseClaimedSet(progress.ClaimedFreeTiersJson);
        var claimedRoyal = ParseClaimedSet(progress.ClaimedRoyalTiersJson);
        var xpPerTier = Math.Max(1, season.XpPerTier);
        var maxXp = season.TotalTiers * xpPerTier;
        var currentTier = Math.Min(season.TotalTiers, progress.SeasonXp / xpPerTier);
        var xpInCurrentTier = currentTier >= season.TotalTiers ? xpPerTier : progress.SeasonXp % xpPerTier;
        var progressPercent = Math.Clamp((int)Math.Round(progress.SeasonXp * 100.0 / Math.Max(1, maxXp)), 0, 100);
        var remainingSeconds = Math.Max(0L, (long)Math.Floor((season.EndsAtUtc - nowUtc).TotalSeconds));

        var tiers = SeasonCatalog.Tiers.Select(t =>
        {
            var unlocked = currentTier >= t.Tier;
            var freeClaimed = claimedFree.Contains(t.Tier);
            var royalClaimed = claimedRoyal.Contains(t.Tier);
            return new SeasonTierDto(
                Tier: t.Tier,
                RequiredXp: t.RequiredXp,
                Unlocked: unlocked,
                FreeReward: new SeasonRewardDto(
                    t.FreeReward.Type,
                    t.FreeReward.Amount,
                    t.FreeReward.CosmeticId,
                    t.FreeReward.LabelFa,
                    Claimed: freeClaimed,
                    CanClaim: unlocked && !freeClaimed),
                RoyalReward: new SeasonRewardDto(
                    t.RoyalReward.Type,
                    t.RoyalReward.Amount,
                    t.RoyalReward.CosmeticId,
                    t.RoyalReward.LabelFa,
                    Claimed: royalClaimed,
                    CanClaim: unlocked && progress.RoyalPassUnlocked && !royalClaimed)
            );
        }).ToList();

        return new SeasonOverviewDto(
            SeasonId: season.Id,
            SeasonNumber: season.SeasonNumber,
            TitleFa: season.TitleFa,
            SubtitleFa: season.SubtitleFa,
            FullNameFa: $"{season.TitleFa}: {season.SubtitleFa}",
            BannerAssetKey: season.BannerAssetKey,
            StartsAtUtc: season.StartsAtUtc,
            EndsAtUtc: season.EndsAtUtc,
            RemainingSeconds: remainingSeconds,
            TotalTiers: season.TotalTiers,
            XpPerTier: xpPerTier,
            MaxSeasonXp: maxXp,
            SeasonXp: progress.SeasonXp,
            CurrentTier: currentTier,
            XpInCurrentTier: xpInCurrentTier,
            ProgressPercent: progressPercent,
            RoyalPassUnlocked: progress.RoyalPassUnlocked,
            RoyalPassGemCost: season.RoyalPassGemCost,
            PeakMmr: progress.PeakMmr,
            PeakLeagueTierId: progress.PeakLeagueTierId,
            PeakLeagueTierNameFa: progress.PeakLeagueTierNameFa,
            Tiers: tiers
        );
    }

    private static HashSet<int> ParseClaimedSet(string? json)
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

    private static SeasonActionResult<T> Ok<T>(T data) =>
        new(SeasonActionError.None, null, null, data);

    private static SeasonActionResult<T> Fail<T>(SeasonActionError error, string code, string message) =>
        new(error, code, message, default);
}
