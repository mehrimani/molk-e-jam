using System.Collections.Concurrent;
using MolkEJam.Api.Localization;
using System.Text.Json;
using Microsoft.AspNetCore.SignalR;
using MolkEJam.Api.Data;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;


public sealed class RoomMember
{
    public string PlayerId { get; set; } = string.Empty;
    public string? UserId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string TokenId { get; set; } = "gorz";
    public PlayerCosmeticLoadout Cosmetics { get; set; } = new();
    public string? ConnectionId { get; set; }
    public bool IsAI { get; set; }
    public bool IsGuestHero { get; set; }
    public bool BotTakeoverActive { get; set; }
    public bool Abandoned { get; set; }
    public bool LeaverPenaltyApplied { get; set; }
    public int ConsecutiveTimeouts { get; set; }
    public DateTime? DisconnectedAtUtc { get; set; }
}

public sealed class GameRoom
{
    public Guid MatchId { get; set; }
    public string RoomCode { get; init; } = string.Empty;
    public string HostName { get; init; } = string.Empty;
    public string Mode { get; init; } = "advanced";
    public bool IsPublic { get; init; } = true;
    public bool IsRanked { get; init; }
    public int? CampaignChapter { get; init; }
    public string? CampaignUserId { get; init; }
    public string? LiveEventId { get; init; }
    public bool Started { get; set; }
    public bool Settled { get; set; }
    public bool HistoryRecorded { get; set; }
    public long TimerVersion { get; set; }
    public ITimer? ActiveTurnTimer { get; set; }
    public TurnTimerEventDto? CurrentTurnTimer { get; set; }
    public List<RoomMember> Members { get; } = [];
    public ConcurrentDictionary<string, string> SpectatorConnectionIds { get; } = new(StringComparer.Ordinal);
    public GameState? State { get; set; }
    public SemaphoreSlim Gate { get; } = new(1, 1);
    public DateTime LastActivityUtc { get; set; } = DateTime.UtcNow;
}
