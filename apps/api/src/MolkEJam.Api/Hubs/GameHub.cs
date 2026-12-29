using System.Security.Claims;
using MolkEJam.Api.Localization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using MolkEJam.Api.Data;
using MolkEJam.Api.Services;
using MolkEJam.Engine;

namespace MolkEJam.Api.Hubs;

[Authorize]
public sealed class GameHub(
    RoomManager rooms,
    TurnTimerService turnTimers,
    IMatchSettlementService settlementService,
    RankedLeagueService rankedLeague,
    AppDbContext db,
    ITreasuryService treasury,
    RajazService rajazService,
    IPresenceStore presenceStore,
    SocialService socialService,
    SpectatorBroadcastService spectatorBroadcast) : Hub
{
    private string GetAuthenticatedUserId()
    {
        var userId = Context.UserIdentifier ?? Context.User?.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(userId))
            throw new HubException(ApiText.Get("hubs.auth_required_room"));
        return userId;
    }

    public async Task<object> CreateRoom(string playerName, string tokenId, string mode = "advanced", bool isPublic = true)
    {
        var userId = GetAuthenticatedUserId();
        var profile = await db.PlayerProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId, Context.ConnectionAborted);

        var heroAccess = HeroAccessPolicy.Resolve(profile, tokenId, takenTokens: null, allowGuestFallback: false);
        if (!heroAccess.Allowed)
            throw new HubException(heroAccess.ErrorMessage ?? HeroAccessPolicy.HeroNotOwnedMessageFa);

        var chosenToken = heroAccess.TokenId;
        var cosmetics = await treasury.GetPublicCosmeticsAsync(userId, chosenToken, Context.ConnectionAborted);
        var room = rooms.CreateRoom(playerName, chosenToken, mode, isPublic, Context.ConnectionId, userId, cosmetics);
        await Groups.AddToGroupAsync(Context.ConnectionId, room.RoomCode);
        var presence = await presenceStore.SetInMatchAsync(userId, room.RoomCode, Context.ConnectionAborted);
        await socialService.NotifyFriendsPresenceChangedAsync(presence, Context.ConnectionAborted);
        return new { roomCode = room.RoomCode, playerId = "p1", tokenId = chosenToken, members = room.Members };
    }

    public async Task<object> JoinRoom(string roomCode, string playerName, string tokenId)
    {
        var userId = GetAuthenticatedUserId();
        var room = rooms.GetRoom(roomCode) ?? throw new HubException(ApiText.Get("hubs.room_not_found"));
        await room.Gate.WaitAsync(Context.ConnectionAborted);
        try
        {
            // Reconnect strictly by authenticated UserId (never by display name)
            var existing = room.Members.FirstOrDefault(m => string.Equals(m.UserId, userId, StringComparison.Ordinal));
            if (existing is not null)
            {
                existing.ConnectionId = Context.ConnectionId;
                existing.DisconnectedAtUtc = null;
                existing.BotTakeoverActive = false;
                existing.ConsecutiveTimeouts = 0;
                var sp = room.State?.Players.FirstOrDefault(p => p.Id == existing.PlayerId);
                if (sp is not null)
                {
                    sp.Connected = true;
                    sp.IsAI = false;
                    sp.BotTakeover = false;
                }
                await Groups.AddToGroupAsync(Context.ConnectionId, room.RoomCode);
                if (room.State is not null)
                {
                    await GameStateProjection.BroadcastStateAsync(Clients, room);
                    if (room.Started && room.State.Phase != "game_over")
                    {
                        if (TurnTimerPolicy.GetActingPlayerId(room.State) == existing.PlayerId && room.CurrentTurnTimer is null)
                        {
                            await turnTimers.ScheduleAndBroadcastAsync(room);
                        }
                        else if (room.CurrentTurnTimer is not null)
                        {
                            await Clients.Caller.SendAsync("TurnTimerStarted", room.CurrentTurnTimer);
                        }
                    }
                }
                return new { roomCode = room.RoomCode, matchId = room.MatchId, playerId = existing.PlayerId, reconnected = true, members = room.Members, state = GameStateProjection.ProjectForPlayer(room.State, existing.PlayerId) };
            }

            if (room.Started || room.Members.Count >= 6)
                throw new HubException(ApiText.Get("hubs.room_full_or_started"));

            var takenTokens = room.Members
                .Select(m => m.TokenId)
                .ToHashSet(StringComparer.OrdinalIgnoreCase);

            var profile = await db.PlayerProfiles
                .AsNoTracking()
                .FirstOrDefaultAsync(p => p.UserId == userId);

            var heroAccess = HeroAccessPolicy.Resolve(profile, tokenId, takenTokens, allowGuestFallback: true);
            if (!heroAccess.Allowed)
                throw new HubException(heroAccess.ErrorMessage ?? HeroAccessPolicy.HeroNotOwnedMessageFa);

            var chosenToken = heroAccess.TokenId;
            var isGuestHero = heroAccess.IsGuestHero;

            string? guestHeroNotice = isGuestHero ? TelemetryPolicy.GuestHeroNoticeFa : null;

            var cosmetics = await treasury.GetPublicCosmeticsAsync(userId, chosenToken, Context.ConnectionAborted);
            var member = new RoomMember
            {
                PlayerId = $"p{room.Members.Count + 1}",
                UserId = userId,
                Name = playerName,
                TokenId = chosenToken,
                Cosmetics = cosmetics,
                ConnectionId = Context.ConnectionId,
                IsGuestHero = isGuestHero
            };
            room.Members.Add(member);
            await Groups.AddToGroupAsync(Context.ConnectionId, room.RoomCode);
            var presence = await presenceStore.SetInMatchAsync(userId, room.RoomCode, Context.ConnectionAborted);
            await socialService.NotifyFriendsPresenceChangedAsync(presence, Context.ConnectionAborted);
            await Clients.Group(room.RoomCode).SendAsync("LobbyUpdated", room.Members);
            if (isGuestHero)
            {
                await Clients.Caller.SendAsync("GuestHeroNotice", new
                {
                    roomCode = room.RoomCode,
                    tokenId = chosenToken,
                    message = guestHeroNotice
                });
            }
            return new
            {
                roomCode = room.RoomCode,
                playerId = member.PlayerId,
                tokenId = chosenToken,
                isGuestHero,
                guestHeroNotice,
                reconnected = false,
                members = room.Members
            };
        }
        finally
        {
            room.Gate.Release();
        }
    }

    public async Task StartMatch(string roomCode, int fillWithBotsTo = 0)
    {
        var userId = GetAuthenticatedUserId();
        var room = rooms.GetRoom(roomCode) ?? throw new HubException(ApiText.Get("hubs.room_not_found_short"));
        await room.Gate.WaitAsync(Context.ConnectionAborted);
        try
        {
            var host = room.Members.FirstOrDefault(m => m.PlayerId == "p1");
            if (host is not null && !string.Equals(host.UserId, userId, StringComparison.Ordinal))
                throw new HubException(ApiText.Get("hubs.host_only_start"));

            if (room.Started) return;
            while (room.Members.Count < Math.Clamp(fillWithBotsTo, 2, 6))
            {
                var nextToken = GameDataLoader.Tokens.First(t => room.Members.All(m => m.TokenId != t.Id)).Id;
                room.Members.Add(new RoomMember
                {
                    PlayerId = $"p{room.Members.Count + 1}",
                    Name = ApiText.Format("defaults.bot_name", room.Members.Count + 1),
                    TokenId = nextToken,
                    Cosmetics = new PlayerCosmeticLoadout { TokenMotif = nextToken },
                    IsAI = true
                });
            }

            var setups = room.Members.Select(m => new PlayerSetupInput(m.PlayerId, m.Name, m.TokenId, m.IsAI, Cosmetics: m.Cosmetics)).ToList();
            room.MatchId = Guid.NewGuid();
            room.Settled = false;
            room.HistoryRecorded = false;
            room.State = GameEngine.CreateGame(setups, room.Mode);
            room.Started = true;
            await rooms.PersistRoomAsync(room);
            await GameStateProjection.BroadcastStateAsync(Clients, room);
            spectatorBroadcast.ScheduleSpectatorState(room, room.State);
            await turnTimers.ScheduleAndBroadcastAsync(room);
        }
        finally
        {
            room.Gate.Release();
        }
    }

    public async Task SendIntent(string roomCode, PlayerIntentDto intent)
    {
        var userId = GetAuthenticatedUserId();
        var room = rooms.GetRoom(roomCode) ?? throw new HubException(ApiText.Get("hubs.room_not_found_short"));
        await room.Gate.WaitAsync(Context.ConnectionAborted);
        try
        {
            var member = room.Members.FirstOrDefault(m => string.Equals(m.UserId, userId, StringComparison.Ordinal))
                ?? throw new HubException(ApiText.Get("hubs.not_room_member"));

            if (room.State is null || room.State.Phase == "game_over") return;

            AuthorizeAndNormalizeIntent(room.State, member, intent);

            member.ConsecutiveTimeouts = 0;
            if (member.BotTakeoverActive)
            {
                member.BotTakeoverActive = false;
                var sp = room.State.Players.FirstOrDefault(p => p.Id == member.PlayerId);
                if (sp is not null)
                {
                    sp.IsAI = false;
                    sp.BotTakeover = false;
                    sp.Connected = true;
                }
            }

            if (GameEngine.Dispatch(room.State, intent))
            {
                await rooms.PersistRoomAsync(room);
                await GameStateProjection.BroadcastStateAsync(Clients, room);
                spectatorBroadcast.ScheduleSpectatorState(room, room.State);
                if (room.State.Phase == "game_over")
                {
                    turnTimers.CancelTimer(room);
                    await settlementService.SettleIfGameOverAsync(room);
                }
                else
                {
                    await turnTimers.ScheduleAndBroadcastAsync(room);
                }
            }
        }
        finally
        {
            room.Gate.Release();
        }
    }

    public async Task ReclaimControl(string roomCode)
    {
        var userId = GetAuthenticatedUserId();
        var room = rooms.GetRoom(roomCode) ?? throw new HubException(ApiText.Get("hubs.room_not_found_short"));
        await room.Gate.WaitAsync(Context.ConnectionAborted);
        try
        {
            var member = room.Members.FirstOrDefault(m => string.Equals(m.UserId, userId, StringComparison.Ordinal))
                ?? throw new HubException(ApiText.Get("hubs.not_room_member"));

            if (member.IsAI) return;

            member.ConnectionId = Context.ConnectionId;
            member.DisconnectedAtUtc = null;
            member.BotTakeoverActive = false;
            member.ConsecutiveTimeouts = 0;

            var sp = room.State?.Players.FirstOrDefault(p => p.Id == member.PlayerId);
            if (sp is not null)
            {
                sp.Connected = true;
                sp.IsAI = false;
                sp.BotTakeover = false;
            }

            if (room.State is not null)
            {
                await rooms.PersistRoomAsync(room);
                await GameStateProjection.BroadcastStateAsync(Clients, room);
                spectatorBroadcast.ScheduleSpectatorState(room, room.State);
                if (room.Started && room.State.Phase != "game_over" &&
                    TurnTimerPolicy.GetActingPlayerId(room.State) == member.PlayerId)
                {
                    await turnTimers.ScheduleAndBroadcastAsync(room);
                }
            }
        }
        finally
        {
            room.Gate.Release();
        }
    }

    public async Task LeaveRoom(string roomCode)
    {
        var userId = GetAuthenticatedUserId();
        var room = rooms.GetRoom(roomCode) ?? throw new HubException(ApiText.Get("hubs.room_not_found_short"));
        await room.Gate.WaitAsync(Context.ConnectionAborted);
        try
        {
            var member = room.Members.FirstOrDefault(m => string.Equals(m.UserId, userId, StringComparison.Ordinal))
                ?? throw new HubException(ApiText.Get("hubs.not_room_member"));

            member.ConnectionId = null;
            await Groups.RemoveFromGroupAsync(Context.ConnectionId, room.RoomCode);
            var leftPresence = await presenceStore.SetInMatchAsync(userId, null, Context.ConnectionAborted);
            await socialService.NotifyFriendsPresenceChangedAsync(leftPresence, Context.ConnectionAborted);

            if (room.IsRanked && room.Started && room.State is not null && room.State.Phase != "game_over")
            {
                member.Abandoned = true;
                member.BotTakeoverActive = true;
                var sp = room.State.Players.FirstOrDefault(p => p.Id == member.PlayerId);
                if (sp is not null)
                {
                    sp.Connected = false;
                    sp.IsAI = true;
                    sp.BotTakeover = true;
                }

                if (room.State.Cycle < 4 && !member.LeaverPenaltyApplied)
                {
                    member.LeaverPenaltyApplied = true;
                    await rankedLeague.ApplyLeaverPenaltyAsync(userId, Context.ConnectionAborted);
                }

                await rooms.PersistRoomAsync(room);
                await Clients.Group(room.RoomCode).SendAsync("BotTakeoverActivated", new
                {
                    roomCode = room.RoomCode,
                    playerId = member.PlayerId,
                    name = member.Name,
                    reason = "abandoned"
                });
                await GameStateProjection.BroadcastStateAsync(Clients, room);
                spectatorBroadcast.ScheduleSpectatorState(room, room.State);
            }
        }
        finally
        {
            room.Gate.Release();
        }
    }

    public async Task<RajazBroadcastDto> SendRajaz(string roomCode, string kind, string itemId)
    {
        var userId = GetAuthenticatedUserId();
        var room = rooms.GetRoom(roomCode) ?? throw new HubException(ApiText.Get("hubs.room_not_found"));

        RoomMember member;
        await room.Gate.WaitAsync(Context.ConnectionAborted);
        try
        {
            member = room.Members.FirstOrDefault(m => string.Equals(m.UserId, userId, StringComparison.Ordinal))
                ?? throw new HubException(ApiText.Get("hubs.not_room_member"));
        }
        finally
        {
            room.Gate.Release();
        }

        var broadcast = await rajazService.CreateValidatedBroadcastAsync(room.RoomCode, member, kind, itemId, Context.ConnectionAborted);
        await Clients.Group(room.RoomCode).SendAsync("RajazBroadcast", broadcast);
        return broadcast;
    }

    public async Task<object> JoinAsSpectator(string roomCode)
    {
        var userId = GetAuthenticatedUserId();
        var room = rooms.GetRoom(roomCode) ?? throw new HubException(ApiText.Get("hubs.room_not_found_spectate"));
        await room.Gate.WaitAsync(Context.ConnectionAborted);
        try
        {
            room.SpectatorConnectionIds[Context.ConnectionId] = userId;
            await Groups.AddToGroupAsync(Context.ConnectionId, SpectatorBroadcastService.SpectatorGroup(room.RoomCode));
            var redactedState = SpectatorBroadcastService.RedactState(room.State);
            return new
            {
                roomCode = room.RoomCode,
                isSpectator = true,
                delaySeconds = (int)SpectatorBroadcastService.SpectatorDelay.TotalSeconds,
                members = room.Members,
                state = redactedState
            };
        }
        finally
        {
            room.Gate.Release();
        }
    }

    public async Task LeaveSpectator(string roomCode)
    {
        var room = rooms.GetRoom(roomCode);
        if (room is not null)
        {
            room.SpectatorConnectionIds.TryRemove(Context.ConnectionId, out _);
            await Groups.RemoveFromGroupAsync(Context.ConnectionId, SpectatorBroadcastService.SpectatorGroup(room.RoomCode));
        }
    }

    private static void AuthorizeAndNormalizeIntent(GameState state, RoomMember member, PlayerIntentDto intent)
    {
        if (state.Phase == "game_over")
            throw new HubException(ApiText.Get("hubs.game_over"));

        switch (intent.Type)
        {
            case "PLACE_BID":
            case "PASS_BID":
            {
                if (state.Phase != "auction" || state.Auction is null)
                    throw new HubException(ApiText.Get("hubs.no_active_auction"));
                if (!state.Auction.EligibleIds.Contains(member.PlayerId) ||
                    state.Auction.PassedIds.Contains(member.PlayerId))
                {
                    throw new HubException(ApiText.Get("hubs.not_eligible_auction"));
                }
                intent.PlayerId = member.PlayerId;
                return;
            }
            case "DUEL_FARRAH_REROLL":
            {
                if (state.Phase != "duel_resolve" || state.ActiveDuel is null)
                    throw new HubException(ApiText.Get("hubs.no_active_duel"));
                if (!string.Equals(state.ActiveDuel.ChallengerId, member.PlayerId, StringComparison.Ordinal) &&
                    !string.Equals(state.ActiveDuel.OpponentId, member.PlayerId, StringComparison.Ordinal))
                {
                    throw new HubException(ApiText.Get("hubs.not_in_duel"));
                }
                intent.PlayerId = member.PlayerId;
                return;
            }
            default:
            {
                var actingPlayerId = TurnTimerPolicy.GetActingPlayerId(state);
                if (!string.Equals(member.PlayerId, actingPlayerId, StringComparison.Ordinal))
                {
                    throw new HubException(ApiText.Get("hubs.not_your_turn"));
                }
                return;
            }
        }
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        rooms.RemoveSpectatorConnection(Context.ConnectionId);
        var (room, member) = await rooms.MarkDisconnectedAsync(Context.ConnectionId);
        if (room is not null && member is not null && room.State is not null)
        {
            await Clients.Group(room.RoomCode).SendAsync("PlayerDisconnected", new { member.PlayerId, member.Name, botTakeoverSeconds = 60 });
        }
        await base.OnDisconnectedAsync(exception);
    }
}
