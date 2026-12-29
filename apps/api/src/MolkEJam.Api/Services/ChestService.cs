using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Localization;
using MolkEJam.Api.Data;

namespace MolkEJam.Api.Services;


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
                    ApiText.Get("chests.ready_title"),
                    ApiText.Format("chests.ready_body", spec.NameFa),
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
                ApiText.Get("chests.free_not_ready"));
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
            return Fail<PlayerChestDto>(ChestActionError.NotFound, "chest_not_found", ApiText.Get("chests.not_found"));

        if (chest.Status == "opened")
            return Fail<PlayerChestDto>(ChestActionError.AlreadyOpened, "chest_already_opened", ApiText.Get("chests.already_opened"));

        if (chest.Status != "locked")
            return Fail<PlayerChestDto>(ChestActionError.AlreadyStarted, "chest_already_started", ApiText.Get("chests.already_started"));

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
                ApiText.Get("chests.another_unlocking"));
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
            return Fail<OpenChestResponseDto>(ChestActionError.NotFound, "chest_not_found", ApiText.Get("chests.not_found"));

        if (chest.Status == "opened")
            return Fail<OpenChestResponseDto>(ChestActionError.AlreadyOpened, "chest_already_opened", ApiText.Get("chests.already_opened"));

        if (chest.Status == "locked" || !chest.UnlocksAtUtc.HasValue)
            return Fail<OpenChestResponseDto>(ChestActionError.NotStarted, "chest_not_started", ApiText.Get("chests.not_started"));

        if (now < chest.UnlocksAtUtc.Value)
            return Fail<OpenChestResponseDto>(ChestActionError.NotReady, "chest_not_ready", ApiText.Get("chests.not_ready"));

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
            return Fail<SpeedupChestResponseDto>(ChestActionError.NotFound, "chest_not_found", ApiText.Get("chests.not_found"));

        if (chest.Status == "opened")
            return Fail<SpeedupChestResponseDto>(ChestActionError.AlreadyOpened, "chest_already_opened", ApiText.Get("chests.already_opened"));

        if (chest.Status == "locked" || !chest.UnlocksAtUtc.HasValue)
            return Fail<SpeedupChestResponseDto>(ChestActionError.NotStarted, "chest_not_started", ApiText.Get("chests.not_started"));

        var remaining = chest.UnlocksAtUtc.Value - now;
        if (remaining <= TimeSpan.Zero || chest.Status == "ready")
            return Fail<SpeedupChestResponseDto>(ChestActionError.AlreadyReady, "chest_already_ready", ApiText.Get("chests.already_ready"));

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
                ApiText.Get("chests.insufficient_gems"));
        }

        if (debit.Error != WalletMutationError.None || debit.Wallet is null)
        {
            return Fail<SpeedupChestResponseDto>(
                ChestActionError.WalletError,
                "wallet_error",
                debit.ErrorMessage ?? ApiText.Get("chests.gem_debit_failed"));
        }

        chest.UnlocksAtUtc = now;
        chest.SpeedupUsed = true;
        chest.Status = "ready";
        await db.SaveChangesAsync(ct);

        var spec = RoyalChestCatalog.GetTierSpec(chest.Tier);
        await notificationService.SendAsync(
            userId,
            "chest_ready",
            ApiText.Get("chests.ready_title"),
            ApiText.Format("chests.ready_speedup_body", spec.NameFa),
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
                baseCredit.ErrorMessage ?? ApiText.Get("chests.gold_credit_failed"));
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
