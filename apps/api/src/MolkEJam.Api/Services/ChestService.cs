using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;

namespace MolkEJam.Api.Services;

public sealed record ChestTierSpec(
    string Tier,
    string NameFa,
    TimeSpan UnlockDuration,
    int BaseTreasuryGold
);

public sealed record CosmeticCatalogItem(
    string CosmeticId,
    string NameFa,
    string Category,
    string Rarity,
    int DuplicateGoldValue
);

public sealed record FreeChestStatusDto(
    int Charges,
    int MaxCharges,
    int RechargeHours,
    DateTime? NextChargeAtUtc,
    int RemainingSeconds,
    bool IsReady
);

public sealed record PlayerChestDto(
    string Id,
    string Tier,
    string TierNameFa,
    int SlotIndex,
    string Status,
    int UnlockDurationSeconds,
    DateTime GrantedAtUtc,
    DateTime? UnlockStartedAtUtc,
    DateTime? UnlocksAtUtc,
    int RemainingSeconds,
    int SpeedupGemCost,
    bool SpeedupUsed
);

public sealed record ChestOverviewDto(
    DateTime ServerNowUtc,
    FreeChestStatusDto FreeChest,
    int MaxVictorySlots,
    IReadOnlyList<PlayerChestDto> VictoryChests
);

public sealed record OpenedCosmeticRewardDto(
    string CosmeticId,
    string NameFa,
    string Category,
    string Rarity,
    bool IsDuplicate,
    int DuplicateGoldAwarded
);

public sealed record OpenChestResponseDto(
    string? ChestId,
    string Tier,
    string TierNameFa,
    int TreasuryGoldAwarded,
    int TotalTreasuryGoldAwarded,
    OpenedCosmeticRewardDto Cosmetic,
    WalletSnapshotDto Wallet,
    ChestOverviewDto Overview
);

public sealed record SpeedupChestResponseDto(
    PlayerChestDto Chest,
    int GemsSpent,
    WalletSnapshotDto Wallet,
    ChestOverviewDto Overview
);

public enum ChestActionError
{
    None,
    NotFound,
    NotReady,
    AlreadyOpened,
    NotStarted,
    AlreadyStarted,
    AnotherChestUnlocking,
    AlreadyReady,
    InsufficientGems,
    WalletError
}

public sealed record ChestActionResult<T>(
    ChestActionError Error,
    string? ErrorCode,
    string? ErrorMessage,
    T? Data
);

public interface IChestService
{
    Task<ChestOverviewDto> GetOverviewAsync(string userId, CancellationToken ct = default);
    Task<ChestActionResult<OpenChestResponseDto>> OpenFreeChestAsync(string userId, CancellationToken ct = default);
    Task<ChestActionResult<PlayerChestDto>> StartVictoryChestAsync(string userId, string chestId, CancellationToken ct = default);
    Task<ChestActionResult<OpenChestResponseDto>> OpenVictoryChestAsync(string userId, string chestId, CancellationToken ct = default);
    Task<ChestActionResult<SpeedupChestResponseDto>> SpeedupVictoryChestAsync(string userId, string chestId, CancellationToken ct = default);
    Task<PlayerChestDto?> GrantVictoryChestForMatchAsync(string userId, Guid matchId, CancellationToken ct = default);
}

public static class RoyalChestCatalog
{
    public const int MaxFreeCharges = 2;
    public const int FreeRechargeHours = 6;
    public const int MaxVictorySlots = 4;

    public static readonly ChestTierSpec Free = new("free", "صندوقِ رایگانِ گنج‌نامه", TimeSpan.FromHours(FreeRechargeHours), 60);
    public static readonly ChestTierSpec Bronze = new("bronze", "صندوقِ برنزی", TimeSpan.FromHours(3), 120);
    public static readonly ChestTierSpec Silver = new("silver", "صندوقِ سیمین", TimeSpan.FromHours(6), 240);
    public static readonly ChestTierSpec Gold = new("gold", "صندوقِ زرین", TimeSpan.FromHours(12), 480);
    public static readonly ChestTierSpec Kiani = new("kiani", "صندوقِ کیانی", TimeSpan.FromHours(24), 900);

    public static readonly ChestTierSpec[] VictoryCycle =
    [
        Bronze, Silver, Bronze, Gold, Bronze, Silver, Bronze, Kiani
    ];

    public static ChestTierSpec GetTierSpec(string tier) => tier switch
    {
        "free" => Free,
        "bronze" => Bronze,
        "silver" => Silver,
        "gold" => Gold,
        "kiani" => Kiani,
        _ => Bronze
    };

    public static int ComputeSpeedupGemCost(TimeSpan remaining)
    {
        if (remaining <= TimeSpan.Zero) return 0;
        return Math.Max(1, (int)Math.Ceiling(remaining.TotalHours * 5.0));
    }

    public static readonly CosmeticCatalogItem[] FreeAndBronzePool =
    [
        new("dice_lapis_filigree", "تاسِ لاجوردِ تذهیب", "dice_skin", "common", 75),
        new("frame_bronze_toranj", "قابِ ترنجِ برنزی", "avatar_frame", "common", 75),
        new("crest_rakhsh_hoof", "نشانِ سُمِ رخش", "relic_crest", "common", 75),
        new("dice_saffron_caravan", "تاسِ زعفرانیِ کاروان", "dice_skin", "common", 75)
    ];

    public static readonly CosmeticCatalogItem[] SilverAndGoldPool =
    [
        new("frame_silver_shamseh", "قابِ شمسهٔ سیمین", "avatar_frame", "rare", 150),
        new("dice_simurgh_feather", "تاسِ پَرِ سیمرغ", "dice_skin", "rare", 150),
        new("theme_persepolis_dawn", "تمِ سپیده‌دمِ تختِ جمشید", "board_theme", "epic", 300),
        new("crest_gorz_gaosar", "نشانِ گرزِ گاوسار", "relic_crest", "rare", 150)
    ];

    public static readonly CosmeticCatalogItem[] KianiPool =
    [
        new("theme_kiani_crown_gold", "تمِ تاجِ کیانیِ زرین", "board_theme", "legendary", 600),
        new("dice_jam_e_jam", "تاسِ جامِ جَم", "dice_skin", "legendary", 600),
        new("frame_derafsh_kavian", "قابِ درفشِ کاویانی", "avatar_frame", "epic", 300)
    ];

    public static CosmeticCatalogItem[] GetPoolForTier(string tier) => tier switch
    {
        "free" or "bronze" => FreeAndBronzePool,
        "silver" or "gold" => SilverAndGoldPool,
        "kiani" => KianiPool,
        _ => FreeAndBronzePool
    };
}

public sealed class ChestService(
    AppDbContext db,
    TimeProvider timeProvider,
    IWalletLedgerService walletLedger,
    INotificationService notificationService) : IChestService
{
    public async Task<ChestOverviewDto> GetOverviewAsync(string userId, CancellationToken ct = default)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var freeState = await GetOrCreateAndRefreshFreeStateAsync(userId, now, ct);

        var activeChests = await db.PlayerChests
            .Where(c => c.UserId == userId && c.Status != "opened")
            .OrderBy(c => c.SlotIndex)
            .ToListAsync(ct);

        var newlyReady = new List<PlayerChestEntity>();
        foreach (var chest in activeChests)
        {
            if (chest.Status == "unlocking" && chest.UnlocksAtUtc.HasValue && now >= chest.UnlocksAtUtc.Value)
            {
                chest.Status = "ready";
                newlyReady.Add(chest);
            }
        }
        if (newlyReady.Count > 0)
        {
            await db.SaveChangesAsync(ct);
            foreach (var chest in newlyReady)
            {
                var spec = RoyalChestCatalog.GetTierSpec(chest.Tier);
                await notificationService.SendAsync(
                    userId,
                    "chest_ready",
                    "صندوقِ گنج‌نامه آمادهٔ گشودن است!",
                    $"{spec.NameFa} شما آماده شد؛ برای دریافت زرِ خزانه و قلم تزئینی آن را بگشایید.",
                    System.Text.Json.JsonSerializer.Serialize(new { chestId = chest.Id, tier = chest.Tier }),
                    ct);
            }
        }

        return BuildOverview(now, freeState, activeChests);
    }

    public async Task<ChestActionResult<OpenChestResponseDto>> OpenFreeChestAsync(string userId, CancellationToken ct = default)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var freeState = await GetOrCreateAndRefreshFreeStateAsync(userId, now, ct);

        if (freeState.Charges <= 0)
        {
            return Fail<OpenChestResponseDto>(
                ChestActionError.NotReady,
                "chest_not_ready",
                "صندوقِ رایگانِ گنج‌نامه هنوز شارژ نشده است.");
        }

        var wasAtCap = freeState.Charges >= RoyalChestCatalog.MaxFreeCharges;
        freeState.Charges--;
        freeState.FreeOpensCount++;
        if (wasAtCap)
        {
            freeState.LastRechargeAtUtc = now;
        }

        var openSequence = freeState.FreeOpensCount;
        await db.SaveChangesAsync(ct);

        var openKey = $"free-chest:{userId}:{openSequence}";
        return await GrantChestRewardsAsync(
            userId,
            chestId: null,
            tierSpec: RoyalChestCatalog.Free,
            rollIndex: openSequence - 1,
            idempotencyPrefix: openKey,
            now: now,
            ct: ct);
    }

    public async Task<ChestActionResult<PlayerChestDto>> StartVictoryChestAsync(string userId, string chestId, CancellationToken ct = default)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var chest = await db.PlayerChests
            .FirstOrDefaultAsync(c => c.Id == chestId && c.UserId == userId, ct);

        if (chest is null)
            return Fail<PlayerChestDto>(ChestActionError.NotFound, "chest_not_found", "صندوقِ گنج‌نامه یافت نشد.");

        if (chest.Status == "opened")
            return Fail<PlayerChestDto>(ChestActionError.AlreadyOpened, "chest_already_opened", "این صندوق پیش‌تر گشوده شده است.");

        if (chest.Status != "locked")
            return Fail<PlayerChestDto>(ChestActionError.AlreadyStarted, "chest_already_started", "شمارش معکوس این صندوق پیش‌تر آغاز شده است.");

        // Only 1 Victory Chest may be actively counting down at a time
        var otherUnlocking = await db.PlayerChests
            .AnyAsync(c =>
                c.UserId == userId &&
                c.Id != chestId &&
                c.Status == "unlocking" &&
                c.UnlocksAtUtc.HasValue &&
                c.UnlocksAtUtc.Value > now, ct);

        if (otherUnlocking)
        {
            return Fail<PlayerChestDto>(
                ChestActionError.AnotherChestUnlocking,
                "another_chest_unlocking",
                "هم‌زمان تنها یک صندوقِ پیروزی می‌تواند در حال شمارش معکوس باشد.");
        }

        chest.Status = "unlocking";
        chest.UnlockStartedAtUtc = now;
        chest.UnlocksAtUtc = now.AddSeconds(chest.UnlockDurationSeconds);
        await db.SaveChangesAsync(ct);

        return Ok(MapChest(chest, now));
    }

    public async Task<ChestActionResult<OpenChestResponseDto>> OpenVictoryChestAsync(string userId, string chestId, CancellationToken ct = default)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var chest = await db.PlayerChests
            .FirstOrDefaultAsync(c => c.Id == chestId && c.UserId == userId, ct);

        if (chest is null)
            return Fail<OpenChestResponseDto>(ChestActionError.NotFound, "chest_not_found", "صندوقِ گنج‌نامه یافت نشد.");

        if (chest.Status == "opened")
            return Fail<OpenChestResponseDto>(ChestActionError.AlreadyOpened, "chest_already_opened", "این صندوق پیش‌تر گشوده شده است.");

        if (chest.Status == "locked" || !chest.UnlocksAtUtc.HasValue)
            return Fail<OpenChestResponseDto>(ChestActionError.NotStarted, "chest_not_started", "ابتدا باید قفل‌گشایی این صندوق را آغاز کنید.");

        if (now < chest.UnlocksAtUtc.Value)
            return Fail<OpenChestResponseDto>(ChestActionError.NotReady, "chest_not_ready", "زمان قفل‌گشایی این صندوق هنوز به پایان نرسیده است.");

        chest.Status = "opened";
        chest.OpenedAtUtc = now;
        await db.SaveChangesAsync(ct);

        var openedVictoryCount = await db.PlayerChests
            .CountAsync(c => c.UserId == userId && c.Status == "opened", ct);

        var tierSpec = RoyalChestCatalog.GetTierSpec(chest.Tier);
        return await GrantChestRewardsAsync(
            userId,
            chestId: chest.Id,
            tierSpec: tierSpec,
            rollIndex: Math.Max(0, openedVictoryCount - 1),
            idempotencyPrefix: $"victory-chest:{chest.Id}",
            now: now,
            ct: ct);
    }

    public async Task<ChestActionResult<SpeedupChestResponseDto>> SpeedupVictoryChestAsync(string userId, string chestId, CancellationToken ct = default)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var chest = await db.PlayerChests
            .FirstOrDefaultAsync(c => c.Id == chestId && c.UserId == userId, ct);

        if (chest is null)
            return Fail<SpeedupChestResponseDto>(ChestActionError.NotFound, "chest_not_found", "صندوقِ گنج‌نامه یافت نشد.");

        if (chest.Status == "opened")
            return Fail<SpeedupChestResponseDto>(ChestActionError.AlreadyOpened, "chest_already_opened", "این صندوق پیش‌تر گشوده شده است.");

        if (chest.Status == "locked" || !chest.UnlocksAtUtc.HasValue)
            return Fail<SpeedupChestResponseDto>(ChestActionError.NotStarted, "chest_not_started", "ابتدا باید قفل‌گشایی این صندوق را آغاز کنید.");

        var remaining = chest.UnlocksAtUtc.Value - now;
        if (remaining <= TimeSpan.Zero || chest.Status == "ready")
            return Fail<SpeedupChestResponseDto>(ChestActionError.AlreadyReady, "chest_already_ready", "این صندوق هم‌اکنون آمادهٔ گشودن است.");

        var gemCost = RoyalChestCatalog.ComputeSpeedupGemCost(remaining);
        var debit = await walletLedger.DebitAsync(
            userId,
            WalletCurrencies.FarrahGems,
            gemCost,
            idempotencyKey: $"chest-speedup:{chest.Id}",
            reason: "chest_speedup",
            referenceId: chest.Id,
            ct: ct);

        if (debit.Error == WalletMutationError.InsufficientBalance)
        {
            return Fail<SpeedupChestResponseDto>(
                ChestActionError.InsufficientGems,
                "insufficient_balance",
                "موجودی گوهرِ فَرّه برای تسریع این صندوق کافی نیست.");
        }

        if (debit.Error != WalletMutationError.None || debit.Wallet is null)
        {
            return Fail<SpeedupChestResponseDto>(
                ChestActionError.WalletError,
                "wallet_error",
                debit.ErrorMessage ?? "خطا در کسر گوهرِ فَرّه.");
        }

        chest.UnlocksAtUtc = now;
        chest.SpeedupUsed = true;
        chest.Status = "ready";
        await db.SaveChangesAsync(ct);

        var spec = RoyalChestCatalog.GetTierSpec(chest.Tier);
        await notificationService.SendAsync(
            userId,
            "chest_ready",
            "صندوقِ گنج‌نامه آمادهٔ گشودن است!",
            $"{spec.NameFa} شما با تسریع آماده شد؛ هم‌اکنون می‌توانید آن را بگشایید.",
            System.Text.Json.JsonSerializer.Serialize(new { chestId = chest.Id, tier = chest.Tier }),
            ct);

        var overview = await GetOverviewAsync(userId, ct);
        return Ok(new SpeedupChestResponseDto(MapChest(chest, now), gemCost, debit.Wallet, overview));
    }

    public async Task<PlayerChestDto?> GrantVictoryChestForMatchAsync(string userId, Guid matchId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId) || matchId == Guid.Empty)
            return null;

        var alreadyGranted = await db.PlayerChests
            .AnyAsync(c => c.UserId == userId && c.SourceMatchId == matchId, ct);
        if (alreadyGranted)
            return null;

        var activeSlots = await db.PlayerChests
            .Where(c => c.UserId == userId && c.Status != "opened")
            .Select(c => c.SlotIndex)
            .ToListAsync(ct);

        if (activeSlots.Count >= RoyalChestCatalog.MaxVictorySlots)
            return null;

        var slotIndex = Enumerable.Range(0, RoyalChestCatalog.MaxVictorySlots)
            .First(s => !activeSlots.Contains(s));

        var now = timeProvider.GetUtcNow().UtcDateTime;
        var freeState = await GetOrCreateAndRefreshFreeStateAsync(userId, now, ct);

        var tierSpec = RoyalChestCatalog.VictoryCycle[freeState.VictoryChestsGrantedCount % RoyalChestCatalog.VictoryCycle.Length];
        freeState.VictoryChestsGrantedCount++;

        var chest = new PlayerChestEntity
        {
            Id = Guid.NewGuid().ToString("N"),
            UserId = userId,
            Tier = tierSpec.Tier,
            SlotIndex = slotIndex,
            Status = "locked",
            UnlockDurationSeconds = (int)tierSpec.UnlockDuration.TotalSeconds,
            GrantedAtUtc = now,
            SourceMatchId = matchId
        };

        db.PlayerChests.Add(chest);
        await db.SaveChangesAsync(ct);

        return MapChest(chest, now);
    }

    private async Task<ChestActionResult<OpenChestResponseDto>> GrantChestRewardsAsync(
        string userId,
        string? chestId,
        ChestTierSpec tierSpec,
        int rollIndex,
        string idempotencyPrefix,
        DateTime now,
        CancellationToken ct)
    {
        var baseGold = tierSpec.BaseTreasuryGold;
        var baseCredit = await walletLedger.CreditAsync(
            userId,
            WalletCurrencies.TreasuryGold,
            baseGold,
            idempotencyKey: $"{idempotencyPrefix}:gold",
            reason: "chest_reward",
            referenceId: chestId ?? idempotencyPrefix,
            ct: ct);

        if (baseCredit.Error != WalletMutationError.None || baseCredit.Wallet is null)
        {
            return Fail<OpenChestResponseDto>(
                ChestActionError.WalletError,
                "wallet_error",
                baseCredit.ErrorMessage ?? "خطا در واریز زرِ خزانه.");
        }

        var wallet = baseCredit.Wallet;
        var pool = RoyalChestCatalog.GetPoolForTier(tierSpec.Tier);
        var rolled = pool[Math.Abs(rollIndex) % pool.Length];

        var alreadyOwned = await db.PlayerOwnedCosmetics
            .AnyAsync(c => c.UserId == userId && c.CosmeticId == rolled.CosmeticId, ct);

        var duplicateGoldAwarded = 0;
        if (alreadyOwned)
        {
            duplicateGoldAwarded = rolled.DuplicateGoldValue;
            var dupCredit = await walletLedger.CreditAsync(
                userId,
                WalletCurrencies.TreasuryGold,
                duplicateGoldAwarded,
                idempotencyKey: $"{idempotencyPrefix}:dup:{rolled.CosmeticId}",
                reason: "chest_duplicate_cosmetic",
                referenceId: rolled.CosmeticId,
                ct: ct);

            if (dupCredit.Error == WalletMutationError.None && dupCredit.Wallet is not null)
            {
                wallet = dupCredit.Wallet;
            }
        }
        else
        {
            db.PlayerOwnedCosmetics.Add(new PlayerOwnedCosmeticEntity
            {
                UserId = userId,
                CosmeticId = rolled.CosmeticId,
                Category = rolled.Category,
                Rarity = rolled.Rarity,
                AcquiredAtUtc = now,
                Source = "royal_chest"
            });
            await db.SaveChangesAsync(ct);
        }

        var cosmeticDto = new OpenedCosmeticRewardDto(
            rolled.CosmeticId,
            rolled.NameFa,
            rolled.Category,
            rolled.Rarity,
            IsDuplicate: alreadyOwned,
            DuplicateGoldAwarded: duplicateGoldAwarded);

        var overview = await GetOverviewAsync(userId, ct);
        return Ok(new OpenChestResponseDto(
            ChestId: chestId,
            Tier: tierSpec.Tier,
            TierNameFa: tierSpec.NameFa,
            TreasuryGoldAwarded: baseGold,
            TotalTreasuryGoldAwarded: baseGold + duplicateGoldAwarded,
            Cosmetic: cosmeticDto,
            Wallet: wallet,
            Overview: overview));
    }

    private async Task<FreeChestStateEntity> GetOrCreateAndRefreshFreeStateAsync(string userId, DateTime now, CancellationToken ct)
    {
        var state = await db.FreeChestStates.FirstOrDefaultAsync(f => f.UserId == userId, ct);
        if (state is null)
        {
            state = new FreeChestStateEntity
            {
                UserId = userId,
                Charges = 1,
                LastRechargeAtUtc = now
            };
            db.FreeChestStates.Add(state);
            await db.SaveChangesAsync(ct);
            return state;
        }

        if (state.Charges < RoyalChestCatalog.MaxFreeCharges)
        {
            var interval = TimeSpan.FromHours(RoyalChestCatalog.FreeRechargeHours);
            var elapsed = now - state.LastRechargeAtUtc;
            if (elapsed >= interval)
            {
                var gained = (int)(elapsed.Ticks / interval.Ticks);
                state.Charges = Math.Min(RoyalChestCatalog.MaxFreeCharges, state.Charges + gained);
                state.LastRechargeAtUtc = state.Charges >= RoyalChestCatalog.MaxFreeCharges
                    ? now
                    : state.LastRechargeAtUtc.AddTicks(interval.Ticks * gained);
                await db.SaveChangesAsync(ct);
            }
        }

        return state;
    }

    private static ChestOverviewDto BuildOverview(DateTime now, FreeChestStateEntity freeState, IReadOnlyList<PlayerChestEntity> activeChests)
    {
        DateTime? nextChargeAt = freeState.Charges >= RoyalChestCatalog.MaxFreeCharges
            ? null
            : freeState.LastRechargeAtUtc.AddHours(RoyalChestCatalog.FreeRechargeHours);

        var freeRemaining = nextChargeAt.HasValue
            ? Math.Max(0, (int)Math.Ceiling((nextChargeAt.Value - now).TotalSeconds))
            : 0;

        var freeDto = new FreeChestStatusDto(
            Charges: freeState.Charges,
            MaxCharges: RoyalChestCatalog.MaxFreeCharges,
            RechargeHours: RoyalChestCatalog.FreeRechargeHours,
            NextChargeAtUtc: nextChargeAt,
            RemainingSeconds: freeRemaining,
            IsReady: freeState.Charges > 0);

        var chestDtos = activeChests.Select(c => MapChest(c, now)).ToList();
        return new ChestOverviewDto(now, freeDto, RoyalChestCatalog.MaxVictorySlots, chestDtos);
    }

    private static PlayerChestDto MapChest(PlayerChestEntity chest, DateTime now)
    {
        var tierSpec = RoyalChestCatalog.GetTierSpec(chest.Tier);
        var effectiveStatus = chest.Status;
        var remaining = TimeSpan.Zero;

        if (chest.Status == "unlocking" && chest.UnlocksAtUtc.HasValue)
        {
            remaining = chest.UnlocksAtUtc.Value - now;
            if (remaining <= TimeSpan.Zero)
            {
                effectiveStatus = "ready";
                remaining = TimeSpan.Zero;
            }
        }

        var remainingSeconds = (int)Math.Ceiling(remaining.TotalSeconds);
        var speedupCost = effectiveStatus == "unlocking"
            ? RoyalChestCatalog.ComputeSpeedupGemCost(remaining)
            : 0;

        return new PlayerChestDto(
            Id: chest.Id,
            Tier: chest.Tier,
            TierNameFa: tierSpec.NameFa,
            SlotIndex: chest.SlotIndex,
            Status: effectiveStatus,
            UnlockDurationSeconds: chest.UnlockDurationSeconds,
            GrantedAtUtc: chest.GrantedAtUtc,
            UnlockStartedAtUtc: chest.UnlockStartedAtUtc,
            UnlocksAtUtc: chest.UnlocksAtUtc,
            RemainingSeconds: remainingSeconds,
            SpeedupGemCost: speedupCost,
            SpeedupUsed: chest.SpeedupUsed);
    }

    private static ChestActionResult<T> Ok<T>(T data) => new(ChestActionError.None, null, null, data);
    private static ChestActionResult<T> Fail<T>(ChestActionError error, string code, string message) => new(error, code, message, default);
}

public sealed class ChestSettlementHook(IServiceScopeFactory scopeFactory) : IMatchSettlementHook
{
    public const int MinimumValidCycles = 4;

    public async Task OnMatchSettledAsync(MatchSettlementContext context, CancellationToken ct = default)
    {
        if (!MatchEligibility.IsEligibleForMetaProgression(context.Room) || context.Summary.CyclesPlayed < MatchEligibility.MinValidCycles)
            return;

        var winnerStanding = context.Summary.Standings
            .FirstOrDefault(s => s.PlayerId == context.Summary.WinnerPlayerId);

        if (winnerStanding is null || string.IsNullOrWhiteSpace(winnerStanding.UserId) || winnerStanding.BotTakeoverActivated)
            return;

        using var scope = scopeFactory.CreateScope();
        var chestService = scope.ServiceProvider.GetRequiredService<IChestService>();
        await chestService.GrantVictoryChestForMatchAsync(winnerStanding.UserId, context.MatchId, ct);
    }
}
