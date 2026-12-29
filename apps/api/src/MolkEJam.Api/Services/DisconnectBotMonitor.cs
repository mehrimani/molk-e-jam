using System.Collections.Concurrent;
using MolkEJam.Api.Localization;
using System.Text.Json;
using Microsoft.AspNetCore.SignalR;
using MolkEJam.Api.Data;
using MolkEJam.Engine;

namespace MolkEJam.Api.Services;


public sealed class DisconnectBotMonitor(
    RoomManager roomManager,
    IHubContext<Hubs.GameHub> hubContext,
    TurnTimerService turnTimers,
    IMatchSettlementService settlementService,
    SpectatorBroadcastService spectatorBroadcast,
    TimeProvider timeProvider) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await Task.Delay(TimeSpan.FromSeconds(5), timeProvider, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }

            var now = timeProvider.GetUtcNow().UtcDateTime;
            roomManager.PruneStaleRooms(now, TimeSpan.FromMinutes(30), TimeSpan.FromHours(2));
            foreach (var room in roomManager.AllRooms)
            {
                if (!room.Started || room.State is null || room.State.Phase == "game_over") continue;
                await room.Gate.WaitAsync(stoppingToken);
                try
                {
                    if (!room.Started || room.State is null || room.State.Phase == "game_over") continue;

                    var changed = false;
                    var newlyTakenOver = new List<RoomMember>();

                    foreach (var member in room.Members)
                    {
                        if (member.ConnectionId is null && !member.IsAI && !member.BotTakeoverActive &&
                            member.DisconnectedAtUtc.HasValue &&
                            now - member.DisconnectedAtUtc.Value >= TurnTimerPolicy.DisconnectTakeoverDuration)
                        {
                            member.BotTakeoverActive = true;
                            var sp = room.State.Players.FirstOrDefault(p => p.Id == member.PlayerId);
                            if (sp is not null)
                            {
                                sp.IsAI = true;
                                sp.BotTakeover = true;
                            }
                            newlyTakenOver.Add(member);
                            changed = true;
                        }
                    }

                    var actingId = TurnTimerPolicy.GetActingPlayerId(room.State);
                    var actingPlayer = room.State.Players.FirstOrDefault(p => p.Id == actingId);
                    var botStepped = false;
                    if (actingPlayer is not null && actingPlayer.IsAI && GameEngine.StepBot(room.State))
                    {
                        changed = true;
                        botStepped = true;
                    }

                    foreach (var member in newlyTakenOver)
                    {
                        await hubContext.Clients.Group(room.RoomCode).SendAsync("BotTakeoverActivated", new
                        {
                            roomCode = room.RoomCode,
                            playerId = member.PlayerId,
                            name = member.Name,
                            reason = "disconnect_timeout"
                        }, stoppingToken);
                    }

                    if (changed)
                    {
                        await roomManager.PersistRoomAsync(room, stoppingToken);
                        await GameStateProjection.BroadcastStateAsync(hubContext.Clients, room, stoppingToken);
                        spectatorBroadcast.ScheduleSpectatorState(room, room.State);

                        if (room.State.Phase == "game_over")
                        {
                            turnTimers.CancelTimer(room);
                            await settlementService.SettleIfGameOverAsync(room, stoppingToken);
                        }
                        else if (botStepped || newlyTakenOver.Count > 0)
                        {
                            await turnTimers.ScheduleAndBroadcastAsync(room, stoppingToken);
                        }
                    }
                }
                finally
                {
                    room.Gate.Release();
                }
            }
        }
    }
}
