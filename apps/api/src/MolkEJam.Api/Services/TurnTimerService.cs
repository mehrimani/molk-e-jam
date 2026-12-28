using Microsoft.AspNetCore.SignalR;
using MolkEJam.Api.Hubs;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;

public sealed record TurnTimerEventDto(
    Guid MatchId,
    string RoomCode,
    string PlayerId,
    string Phase,
    bool IsSubDecision,
    int DurationSeconds,
    DateTime StartedAtUtc,
    DateTime EndsAtUtc
);

public static class TurnTimerPolicy
{
    public static readonly TimeSpan MainTurnDuration = TimeSpan.FromSeconds(35);
    public static readonly TimeSpan SubDecisionDuration = TimeSpan.FromSeconds(15);
    public static readonly TimeSpan DisconnectTakeoverDuration = TimeSpan.FromSeconds(60);

    public static bool IsSubDecisionPhase(string phase) => phase is
        "auction" or "duel_offer" or "duel_resolve" or "rent_decision" or "card_drawn" or "trade_decision";

    public static TimeSpan GetDuration(string phase) =>
        IsSubDecisionPhase(phase) ? SubDecisionDuration : MainTurnDuration;

    public static string GetActingPlayerId(GameState state)
    {
        if (state.Phase == "auction" && state.Auction is not null && state.Auction.EligibleIds.Count > 0)
        {
            var idx = Math.Clamp(state.Auction.TurnCursor, 0, state.Auction.EligibleIds.Count - 1);
            return state.Auction.EligibleIds[idx];
        }

        if (state.Phase == "debt" && state.PendingDebt is not null)
        {
            return state.PendingDebt.DebtorId;
        }

        return GameEngine.CurrentPlayer(state).Id;
    }

    public static bool ExecuteSafeTimeoutAction(GameState state, string actingPlayerId)
    {
        if (state.Phase == "game_over") return false;

        return state.Phase switch
        {
            "pre_roll" => GameEngine.Dispatch(state, new PlayerIntentDto { Type = "START_ROLL" }),
            "dice_decision" => GameEngine.Dispatch(state, new PlayerIntentDto { Type = "CONFIRM_DICE_MOVE" }),
            "landed_unowned" => GameEngine.Dispatch(state, new PlayerIntentDto { Type = "DECLINE_TO_AUCTION" }),
            "rent_decision" => GameEngine.Dispatch(state, new PlayerIntentDto
            {
                Type = "RESOLVE_RENT",
                Choice = state.PendingRent?.CanUseGorz == true ? "gorz" : "pay"
            }),
            "card_drawn" => GameEngine.Dispatch(state, new PlayerIntentDto { Type = "RESOLVE_CARD" }),
            "duel_offer" => GameEngine.Dispatch(state, new PlayerIntentDto { Type = "OFFER_DUEL_DECISION", Accept = false }),
            "duel_resolve" => GameEngine.Dispatch(state, new PlayerIntentDto { Type = "FINALIZE_DUEL" }),
            "auction" => state.Auction is not null && GameEngine.Dispatch(state, new PlayerIntentDto
            {
                Type = "PASS_BID",
                PlayerId = actingPlayerId
            }),
            "debt" => state.PendingDebt is not null &&
                      (state.Players.FirstOrDefault(p => p.Id == state.PendingDebt.DebtorId)?.Money >= state.PendingDebt.Amount
                          ? GameEngine.Dispatch(state, new PlayerIntentDto { Type = "SETTLE_DEBT" })
                          : GameEngine.Dispatch(state, new PlayerIntentDto { Type = "DECLARE_BANKRUPTCY" })),
            "post_action" => GameEngine.Dispatch(state, new PlayerIntentDto { Type = "END_TURN" }),
            _ => false
        };
    }
}

public sealed class TurnTimerService(
    RoomManager roomManager,
    IHubContext<GameHub> hubContext,
    IMatchSettlementService settlementService,
    SpectatorBroadcastService spectatorBroadcast,
    TimeProvider timeProvider)
{
    /// <summary>
    /// Must be called while holding <paramref name="room"/>.Gate.
    /// Cancels any previous timer and schedules a new server-authoritative deadline if a human player is acting.
    /// </summary>
    public async Task ScheduleAndBroadcastAsync(GameRoom room, CancellationToken ct = default)
    {
        room.ActiveTurnTimer?.Dispose();
        room.ActiveTurnTimer = null;
        room.TimerVersion++;

        if (!room.Started || room.State is null || room.State.Phase == "game_over")
        {
            room.CurrentTurnTimer = null;
            return;
        }

        var actingPlayerId = TurnTimerPolicy.GetActingPlayerId(room.State);
        var actingPlayer = room.State.Players.FirstOrDefault(p => p.Id == actingPlayerId);
        if (actingPlayer is null || actingPlayer.IsAI)
        {
            room.CurrentTurnTimer = null;
            return;
        }

        var phase = room.State.Phase;
        var isSubDecision = TurnTimerPolicy.IsSubDecisionPhase(phase);
        var duration = TurnTimerPolicy.GetDuration(phase);
        var startedAtUtc = timeProvider.GetUtcNow().UtcDateTime;
        var endsAtUtc = startedAtUtc.Add(duration);

        var evt = new TurnTimerEventDto(
            MatchId: room.MatchId,
            RoomCode: room.RoomCode,
            PlayerId: actingPlayerId,
            Phase: phase,
            IsSubDecision: isSubDecision,
            DurationSeconds: (int)duration.TotalSeconds,
            StartedAtUtc: startedAtUtc,
            EndsAtUtc: endsAtUtc
        );

        room.CurrentTurnTimer = evt;
        var expectedVersion = room.TimerVersion;
        var roomCode = room.RoomCode;

        room.ActiveTurnTimer = timeProvider.CreateTimer(
            _ => _ = HandleTimeoutAsync(roomCode, expectedVersion),
            null,
            duration,
            Timeout.InfiniteTimeSpan);

        await hubContext.Clients.Group(room.RoomCode).SendAsync("TurnTimerStarted", evt, ct);
    }

    public void CancelTimer(GameRoom room)
    {
        room.ActiveTurnTimer?.Dispose();
        room.ActiveTurnTimer = null;
        room.TimerVersion++;
        room.CurrentTurnTimer = null;
    }

    private async Task HandleTimeoutAsync(string roomCode, long expectedVersion)
    {
        var room = roomManager.GetRoom(roomCode);
        if (room is null) return;

        await room.Gate.WaitAsync();
        try
        {
            if (room.TimerVersion != expectedVersion || !room.Started || room.State is null || room.State.Phase == "game_over")
                return;

            var actingPlayerId = TurnTimerPolicy.GetActingPlayerId(room.State);
            var member = room.Members.FirstOrDefault(m => m.PlayerId == actingPlayerId);
            var statePlayer = room.State.Players.FirstOrDefault(p => p.Id == actingPlayerId);

            if (member is null || statePlayer is null || statePlayer.IsAI)
                return;

            member.ConsecutiveTimeouts++;
            var botTakeoverActivated = false;

            if (member.ConsecutiveTimeouts >= 2 && !member.BotTakeoverActive)
            {
                member.BotTakeoverActive = true;
                statePlayer.IsAI = true;
                statePlayer.BotTakeover = true;
                botTakeoverActivated = true;
            }

            var changed = TurnTimerPolicy.ExecuteSafeTimeoutAction(room.State, actingPlayerId);

            if (botTakeoverActivated)
            {
                await hubContext.Clients.Group(room.RoomCode).SendAsync("BotTakeoverActivated", new
                {
                    roomCode = room.RoomCode,
                    playerId = member.PlayerId,
                    name = member.Name,
                    reason = "consecutive_timeouts"
                });
            }

            if (changed || botTakeoverActivated)
            {
                await roomManager.PersistRoomAsync(room);
                await hubContext.Clients.Group(room.RoomCode).SendAsync("StateUpdated", room.State);
                spectatorBroadcast.ScheduleSpectatorState(room, room.State);
            }

            if (room.State.Phase == "game_over")
            {
                CancelTimer(room);
                await settlementService.SettleIfGameOverAsync(room);
            }
            else
            {
                await ScheduleAndBroadcastAsync(room);
            }
        }
        finally
        {
            room.Gate.Release();
        }
    }
}
