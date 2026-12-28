using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;

namespace MolkEJam.Api.Services;

public sealed record SeasonRewardDto(
    string Type,
    int Amount,
    string? CosmeticId,
    string LabelFa,
    bool Claimed,
    bool CanClaim
);

public sealed record SeasonTierDto(
    int Tier,
    int RequiredXp,
    bool Unlocked,
    SeasonRewardDto FreeReward,
    SeasonRewardDto RoyalReward
);

public sealed record SeasonOverviewDto(
    string SeasonId,
    int SeasonNumber,
    string TitleFa,
    string SubtitleFa,
    string FullNameFa,
    string BannerAssetKey,
    DateTime StartsAtUtc,
    DateTime EndsAtUtc,
    long RemainingSeconds,
    int TotalTiers,
    int XpPerTier,
    int MaxSeasonXp,
    int SeasonXp,
    int CurrentTier,
    int XpInCurrentTier,
    int ProgressPercent,
    bool RoyalPassUnlocked,
    int RoyalPassGemCost,
    int PeakMmr,
    string PeakLeagueTierId,
    string PeakLeagueTierNameFa,
    IReadOnlyList<SeasonTierDto> Tiers
);

public sealed record ClaimSeasonTierRequest(string Track);

public sealed record ClaimSeasonTierResponse(
    string SeasonId,
    int Tier,
    string Track,
    bool AlreadyClaimed,
    SeasonRewardDto Reward,
    WalletSnapshotDto? Wallet,
    SeasonOverviewDto Season
);

public sealed record UnlockRoyalPassResponse(
    string SeasonId,
    bool AlreadyUnlocked,
    int GemsSpent,
    WalletSnapshotDto Wallet,
    SeasonOverviewDto Season
);

public enum SeasonActionError
{
    None,
    UserNotFound,
    InvalidInput,
    TierLocked,
    RoyalPassRequired,
    InsufficientGems,
    Conflict
}

public sealed record SeasonActionResult<T>(
    SeasonActionError Error,
    string? Code,
    string? ErrorMessage,
    T? Data
);

public interface ISeasonService
{
    Task<SeasonEntity> EnsureActiveSeasonAsync(CancellationToken ct = default);
    Task<bool> RolloverIfEndedAsync(CancellationToken ct = default);
    Task<SeasonOverviewDto?> GetCurrentSeasonAsync(string userId, CancellationToken ct = default);
    Task AddSeasonXpAsync(string userId, int xpAmount, string source, CancellationToken ct = default);
    Task RecordMatchSeasonXpAsync(MatchSettlementContext context, CancellationToken ct = default);
    Task<SeasonActionResult<ClaimSeasonTierResponse>> ClaimTierRewardAsync(
        string userId,
        int tier,
        string? track,
        CancellationToken ct = default);
    Task<SeasonActionResult<UnlockRoyalPassResponse>> UnlockRoyalPassAsync(
        string userId,
        CancellationToken ct = default);
    Task<bool> UnlockRoyalPassFromIapAsync(
        string userId,
        string externalReceiptId,
        CancellationToken ct = default);
}

public sealed class SeasonService(
    AppDbContext db,
    IWalletLedgerService walletLedger,
    ITreasuryService treasuryService,
    INotificationService notificationService,
    ILeaderboardStore leaderboardStore,
    TimeProvider timeProvider) : ISeasonService
{
    public const int MinimumValidCycle = 4;
    public const int WinnerMatchXp = 600;
    public const int ParticipantMatchXp = 300;

    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);
    private static readonly SemaphoreSlim RolloverGate = new(1, 1);

    public async Task<SeasonEntity> EnsureActiveSeasonAsync(CancellationToken ct = default)
    {
        await RolloverIfEndedAsync(ct);

        var active = await db.Seasons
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

            var now = timeProvider.GetUtcNow().UtcDateTime;
            var meta = SeasonCatalog.GetSeasonMetadata(SeasonCatalog.DefaultSeasonNumber);
            var seeded = new SeasonEntity
            {
                Id = meta.Id,
                SeasonNumber = meta.SeasonNumber,
                TitleFa = meta.TitleFa,
                SubtitleFa = meta.SubtitleFa,
                BannerAssetKey = meta.BannerAssetKey,
                StartsAtUtc = now,
                EndsAtUtc = now.AddDays(SeasonCatalog.DurationDays),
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
                            reason: $"پاداش پایان {ending.TitleFa} ({peakReward.LeagueTierNameFa})",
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
                            reason: $"پاداش پایان {ending.TitleFa} ({peakReward.LeagueTierNameFa})",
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
                        $"پاداش پایان {ending.TitleFa}: {ending.SubtitleFa}",
                        $"بالاترین ردهٔ شما در فصل: {peakReward.LeagueTierNameFa} — پاداش {peakReward.TreasuryGold} زرِ خزانه و {peakReward.FarrahGems} گوهرِ فَرّه به خزانه واریز شد.",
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
            return true;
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
            return Fail<ClaimSeasonTierResponse>(SeasonActionError.UserNotFound, "user_not_found", "کاربر یافت نشد.");

        if (tier < 1 || tier > SeasonCatalog.TotalTiers)
            return Fail<ClaimSeasonTierResponse>(SeasonActionError.InvalidInput, "invalid_tier", "شمارهٔ پلهٔ گذرنامهٔ فصلی باید بین ۱ تا ۵۰ باشد.");

        var normalizedTrack = SeasonTracks.Normalize(track);
        if (normalizedTrack is null)
            return Fail<ClaimSeasonTierResponse>(SeasonActionError.InvalidInput, "invalid_track", "مسیر جایزه باید free یا royal باشد.");

        var profile = await db.PlayerProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null)
            return Fail<ClaimSeasonTierResponse>(SeasonActionError.UserNotFound, "user_not_found", "پروفایل پهلوان یافت نشد.");

        var season = await EnsureActiveSeasonAsync(ct);
        var progress = await EnsurePlayerProgressAsync(userId, season, profile.Mmr, ct);

        if (progress.CurrentTier < tier)
            return Fail<ClaimSeasonTierResponse>(SeasonActionError.TierLocked, "tier_locked", $"پلهٔ {tier} هنوز باز نشده است.");

        if (normalizedTrack == SeasonTracks.Royal && !progress.RoyalPassUnlocked)
            return Fail<ClaimSeasonTierResponse>(SeasonActionError.RoyalPassRequired, "royal_pass_required", "برای دریافت جوایز پیمانِ شاهی، ابتدا باید پیمانِ شاهی را فعال کنید.");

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
                reason: $"جایزه پلهٔ {tier} گذرنامهٔ فصلی ({(normalizedTrack == SeasonTracks.Royal ? "پیمانِ شاهی" : "خوانِ همگانی")})",
                referenceId: $"{season.Id}:t{tier}:{normalizedTrack}",
                ct: ct);
            if (credit.Error != WalletMutationError.None)
                return Fail<ClaimSeasonTierResponse>(SeasonActionError.Conflict, "wallet_credit_failed", credit.ErrorMessage ?? "خطا در واریز زرِ خزانه.");
            updatedWallet = credit.Wallet;
        }
        else if (rewardDef.Type == SeasonRewardTypes.FarrahGems)
        {
            var credit = await walletLedger.CreditAsync(
                userId,
                WalletCurrencies.FarrahGems,
                rewardDef.Amount,
                idempotencyKey: $"season:{season.Id}:t{tier}:{normalizedTrack}:{userId}",
                reason: $"جایزه پلهٔ {tier} گذرنامهٔ فصلی ({(normalizedTrack == SeasonTracks.Royal ? "پیمانِ شاهی" : "خوانِ همگانی")})",
                referenceId: $"{season.Id}:t{tier}:{normalizedTrack}",
                ct: ct);
            if (credit.Error != WalletMutationError.None)
                return Fail<ClaimSeasonTierResponse>(SeasonActionError.Conflict, "wallet_credit_failed", credit.ErrorMessage ?? "خطا در واریز گوهرِ فَرّه.");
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
                return Fail<ClaimSeasonTierResponse>(SeasonActionError.Conflict, grant.ErrorCode ?? "cosmetic_grant_failed", grant.ErrorMessage ?? "خطا در اعطای قلم تزئینی.");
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
            return Fail<UnlockRoyalPassResponse>(SeasonActionError.UserNotFound, "user_not_found", "کاربر یافت نشد.");

        var profile = await db.PlayerProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null)
            return Fail<UnlockRoyalPassResponse>(SeasonActionError.UserNotFound, "user_not_found", "پروفایل پهلوان یافت نشد.");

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
            reason: $"فعال‌سازی پیمانِ شاهی ({season.TitleFa}: {season.SubtitleFa})",
            referenceId: season.Id,
            ct: ct);

        if (debit.Error == WalletMutationError.InsufficientBalance)
            return Fail<UnlockRoyalPassResponse>(SeasonActionError.InsufficientGems, "insufficient_gems", debit.ErrorMessage ?? "موجودی گوهرِ فَرّه برای فعال‌سازی پیمانِ شاهی کافی نیست.");

        if (debit.Error != WalletMutationError.None || debit.Wallet is null)
            return Fail<UnlockRoyalPassResponse>(SeasonActionError.Conflict, "wallet_debit_failed", debit.ErrorMessage ?? "خطا در کسر گوهرِ فَرّه.");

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

public sealed class SeasonSettlementHook(IServiceScopeFactory scopeFactory) : IMatchSettlementHook
{
    public async Task OnMatchSettledAsync(MatchSettlementContext context, CancellationToken ct = default)
    {
        using var scope = scopeFactory.CreateScope();
        var seasonService = scope.ServiceProvider.GetRequiredService<ISeasonService>();
        await seasonService.RecordMatchSeasonXpAsync(context, ct);
    }
}
