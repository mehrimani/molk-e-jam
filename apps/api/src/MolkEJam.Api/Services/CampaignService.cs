using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;

public sealed record CampaignChapterStatusDto(
    int Chapter,
    string Title,
    string Subtitle,
    string ObjectiveTitle,
    string Description,
    string TileAssetKey,
    int RewardTreasuryGold,
    int RewardFarrahXp,
    int OpponentCount,
    string Status,
    bool Completed,
    bool RewardClaimed,
    int Attempts,
    DateTime? FirstCompletedAtUtc
);

public sealed record CampaignOverviewDto(
    int CurrentChapter,
    int CompletedCount,
    int TotalChapters,
    IReadOnlyList<CampaignChapterStatusDto> Chapters
);

public sealed record StartCampaignRequest(string? TokenId = null);

public sealed record CampaignStartResponse(
    string RoomCode,
    Guid MatchId,
    int Chapter,
    string Title,
    string ObjectiveTitle,
    GameState State
);

public enum CampaignStartError
{
    None,
    InvalidChapter,
    UserNotFound,
    ChapterLocked,
    HeroNotOwned
}

public sealed record CampaignStartResult(
    CampaignStartError Error,
    string? ErrorMessage,
    CampaignStartResponse? Response
);

public sealed class CampaignService(
    AppDbContext db,
    RoomManager roomManager,
    TurnTimerService turnTimers,
    IWalletLedgerService walletLedger,
    TimeProvider timeProvider)
{
    public async Task<CampaignOverviewDto> GetOverviewAsync(string userId, CancellationToken ct = default)
    {
        var progressByChapter = await db.CampaignProgress
            .AsNoTracking()
            .Where(c => c.UserId == userId)
            .ToDictionaryAsync(c => c.Chapter, ct);

        var chapters = new List<CampaignChapterStatusDto>(CampaignScenarios.TotalChapters);
        var completedCount = 0;
        var highestConsecutiveCompleted = 0;

        foreach (var def in CampaignScenarios.Chapters)
        {
            progressByChapter.TryGetValue(def.Chapter, out var progress);
            var completed = progress?.Completed ?? false;
            if (completed)
            {
                completedCount++;
                if (def.Chapter == highestConsecutiveCompleted + 1)
                {
                    highestConsecutiveCompleted = def.Chapter;
                }
            }

            var isUnlocked = def.Chapter == 1 ||
                             (progressByChapter.TryGetValue(def.Chapter - 1, out var prev) && prev.Completed);

            var status = completed ? "completed" : isUnlocked ? "unlocked" : "locked";

            chapters.Add(new CampaignChapterStatusDto(
                Chapter: def.Chapter,
                Title: def.Title,
                Subtitle: def.Subtitle,
                ObjectiveTitle: def.ObjectiveTitle,
                Description: def.Description,
                TileAssetKey: def.TileAssetKey,
                RewardTreasuryGold: def.RewardTreasuryGold,
                RewardFarrahXp: def.RewardFarrahXp,
                OpponentCount: def.Opponents.Count,
                Status: status,
                Completed: completed,
                RewardClaimed: progress?.RewardClaimed ?? false,
                Attempts: progress?.Attempts ?? 0,
                FirstCompletedAtUtc: progress?.FirstCompletedAtUtc
            ));
        }

        var currentChapter = Math.Min(CampaignScenarios.TotalChapters, highestConsecutiveCompleted + 1);
        return new CampaignOverviewDto(currentChapter, completedCount, CampaignScenarios.TotalChapters, chapters);
    }

    public async Task<CampaignStartResult> StartChapterAsync(
        string userId,
        int chapter,
        string? tokenId,
        CancellationToken ct = default)
    {
        if (chapter < 1 || chapter > CampaignScenarios.TotalChapters)
        {
            return new CampaignStartResult(
                CampaignStartError.InvalidChapter,
                "شمارهٔ خوانِ کارزارِ هفت‌خوان باید بین ۱ تا ۷ باشد.",
                null);
        }

        var profile = await db.PlayerProfiles.FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null)
        {
            return new CampaignStartResult(
                CampaignStartError.UserNotFound,
                "پروفایل پهلوان یافت نشد.",
                null);
        }

        if (chapter > 1)
        {
            var prevCompleted = await db.CampaignProgress
                .AsNoTracking()
                .AnyAsync(c => c.UserId == userId && c.Chapter == chapter - 1 && c.Completed, ct);

            if (!prevCompleted)
            {
                return new CampaignStartResult(
                    CampaignStartError.ChapterLocked,
                    $"خوان {chapter} هنوز قفل است؛ ابتدا خوان {chapter - 1} را تکمیل کنید.",
                    null);
            }
        }

        var heroAccess = HeroAccessPolicy.Resolve(profile, tokenId, takenTokens: null, allowGuestFallback: false);
        if (!heroAccess.Allowed)
        {
            return new CampaignStartResult(
                CampaignStartError.HeroNotOwned,
                heroAccess.ErrorMessage ?? HeroAccessPolicy.HeroNotOwnedMessageFa,
                null);
        }

        var chosenToken = heroAccess.TokenId;
        var now = timeProvider.GetUtcNow().UtcDateTime;

        var progress = await db.CampaignProgress
            .FirstOrDefaultAsync(c => c.UserId == userId && c.Chapter == chapter, ct);
        if (progress is null)
        {
            progress = new CampaignProgressEntity
            {
                UserId = userId,
                Chapter = chapter,
                Attempts = 1,
                UpdatedAtUtc = now
            };
            db.CampaignProgress.Add(progress);
        }
        else
        {
            progress.Attempts++;
            progress.UpdatedAtUtc = now;
        }
        await db.SaveChangesAsync(ct);

        var def = CampaignScenarios.GetChapter(chapter);
        var room = await roomManager.CreateCampaignRoomAsync(chapter, userId, profile.DisplayName, chosenToken);
        await turnTimers.ScheduleAndBroadcastAsync(room, ct);

        var response = new CampaignStartResponse(
            RoomCode: room.RoomCode,
            MatchId: room.MatchId,
            Chapter: chapter,
            Title: def.Title,
            ObjectiveTitle: def.ObjectiveTitle,
            State: GameStateProjection.ProjectForPlayer(room.State, "p1")!
        );

        return new CampaignStartResult(CampaignStartError.None, null, response);
    }

    public async Task RecordChapterVictoryAsync(string userId, int chapter, Guid matchId, CancellationToken ct = default)
    {
        if (chapter < 1 || chapter > CampaignScenarios.TotalChapters) return;

        var def = CampaignScenarios.GetChapter(chapter);
        var now = timeProvider.GetUtcNow().UtcDateTime;

        var progress = await db.CampaignProgress
            .FirstOrDefaultAsync(c => c.UserId == userId && c.Chapter == chapter, ct);

        if (progress is null)
        {
            progress = new CampaignProgressEntity
            {
                UserId = userId,
                Chapter = chapter,
                Attempts = 1,
                Completed = true,
                RewardClaimed = false,
                FirstCompletedAtUtc = now,
                UpdatedAtUtc = now
            };
            db.CampaignProgress.Add(progress);
        }
        else
        {
            progress.Completed = true;
            progress.FirstCompletedAtUtc ??= now;
            progress.UpdatedAtUtc = now;
        }

        var shouldGrantReward = !progress.RewardClaimed;
        if (shouldGrantReward)
        {
            progress.RewardClaimed = true;
        }

        await db.SaveChangesAsync(ct);

        if (!shouldGrantReward) return;

        // One-time Treasury Gold credit through the immutable wallet ledger (idempotent per user+chapter)
        var idempotencyKey = $"campaign:ch{chapter}:user:{userId}:gold";
        await walletLedger.CreditAsync(
            userId: userId,
            currency: WalletCurrencies.TreasuryGold,
            amount: def.RewardTreasuryGold,
            idempotencyKey: idempotencyKey,
            reason: $"پاداش تکمیل خوان {chapter} کارزارِ هفت‌خوان",
            referenceId: matchId.ToString("N"),
            ct: ct);

        // One-time Farrah XP grant on player profile
        var profile = await db.PlayerProfiles.FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is not null)
        {
            profile.FarrahXp += def.RewardFarrahXp;
            profile.Level = PlayerLevelCurve.ApplyMonotonic(profile.Level, profile.FarrahXp);
            profile.UpdatedAtUtc = now;
            await db.SaveChangesAsync(ct);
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
            // Ignore malformed JSON and fall back to default token
        }

        return "rakhsh";
    }
}

public sealed class CampaignSettlementHook(IServiceScopeFactory scopeFactory) : IMatchSettlementHook
{
    public async Task OnMatchSettledAsync(MatchSettlementContext context, CancellationToken ct = default)
    {
        if (context.Room.CampaignChapter is not int chapter ||
            string.IsNullOrWhiteSpace(context.Room.CampaignUserId))
        {
            return;
        }

        var humanStanding = context.Summary.Standings
            .FirstOrDefault(s => string.Equals(s.UserId, context.Room.CampaignUserId, StringComparison.Ordinal));

        if (humanStanding is null ||
            !string.Equals(context.Summary.WinnerPlayerId, humanStanding.PlayerId, StringComparison.Ordinal))
        {
            return;
        }

        using var scope = scopeFactory.CreateScope();
        var campaignService = scope.ServiceProvider.GetRequiredService<CampaignService>();
        await campaignService.RecordChapterVictoryAsync(
            context.Room.CampaignUserId,
            chapter,
            context.MatchId,
            ct);
    }
}
