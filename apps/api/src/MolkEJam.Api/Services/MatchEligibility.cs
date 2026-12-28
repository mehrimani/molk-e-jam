namespace MolkEJam.Api.Services;

public static class MatchEligibility
{
    public const int MinValidCycles = 4;

    public static bool IsCampaignMatch(GameRoom room) =>
        room.CampaignChapter.HasValue ||
        string.Equals(room.Mode, "campaign", StringComparison.OrdinalIgnoreCase);

    public static bool IsEligibleForMetaProgression(GameRoom room) =>
        room.IsPublic ||
        room.IsRanked ||
        room.CampaignChapter.HasValue ||
        !string.IsNullOrEmpty(room.LiveEventId);
}
