import { HubConnection, HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import type {
  BotTakeoverEvent,
  GuestHeroNoticeEventDto,
  JoinRoomResponseDto,
  MatchSummaryDto,
  RajazBroadcastEvent,
  RajazKind,
  SpectatorJoinResponseDto,
  TurnTimerEvent
} from '@molk/contracts';
import { getValidAccessToken } from '../../auth/api/authClient';

export function createAuthenticatedGameHubConnection(hubUrl = '/hubs/game'): HubConnection {
  return new HubConnectionBuilder()
    .withUrl(hubUrl, {
      accessTokenFactory: () => getValidAccessToken()
    })
    .withAutomaticReconnect()
    .configureLogging(LogLevel.Warning)
    .build();
}

export interface MatchHubEventHandlers {
  onTurnTimerStarted?: (evt: TurnTimerEvent) => void;
  onBotTakeoverActivated?: (evt: BotTakeoverEvent) => void;
  onMatchSummaryReady?: (summary: MatchSummaryDto) => void;
  onGuestHeroNotice?: (evt: GuestHeroNoticeEventDto) => void;
  onRajazBroadcast?: (evt: RajazBroadcastEvent) => void;
}

export function bindMatchLifecycleEvents(connection: HubConnection, handlers: MatchHubEventHandlers): () => void {
  if (handlers.onTurnTimerStarted) {
    connection.on('TurnTimerStarted', handlers.onTurnTimerStarted);
  }
  if (handlers.onBotTakeoverActivated) {
    connection.on('BotTakeoverActivated', handlers.onBotTakeoverActivated);
  }
  if (handlers.onMatchSummaryReady) {
    connection.on('MatchSummaryReady', handlers.onMatchSummaryReady);
  }
  if (handlers.onGuestHeroNotice) {
    connection.on('GuestHeroNotice', handlers.onGuestHeroNotice);
  }
  if (handlers.onRajazBroadcast) {
    connection.on('RajazBroadcast', handlers.onRajazBroadcast);
  }

  return () => {
    if (handlers.onTurnTimerStarted) {
      connection.off('TurnTimerStarted', handlers.onTurnTimerStarted);
    }
    if (handlers.onBotTakeoverActivated) {
      connection.off('BotTakeoverActivated', handlers.onBotTakeoverActivated);
    }
    if (handlers.onMatchSummaryReady) {
      connection.off('MatchSummaryReady', handlers.onMatchSummaryReady);
    }
    if (handlers.onGuestHeroNotice) {
      connection.off('GuestHeroNotice', handlers.onGuestHeroNotice);
    }
    if (handlers.onRajazBroadcast) {
      connection.off('RajazBroadcast', handlers.onRajazBroadcast);
    }
  };
}

export function joinGameRoom(
  connection: HubConnection,
  roomCode: string,
  playerName: string,
  tokenId: string
): Promise<JoinRoomResponseDto> {
  return connection.invoke<JoinRoomResponseDto>('JoinRoom', roomCode, playerName, tokenId);
}

export function reclaimMatchControl(connection: HubConnection, roomCode: string): Promise<void> {
  return connection.invoke('ReclaimControl', roomCode);
}

export function sendRajaz(
  connection: HubConnection,
  roomCode: string,
  kind: RajazKind,
  itemId: string
): Promise<RajazBroadcastEvent> {
  return connection.invoke<RajazBroadcastEvent>('SendRajaz', roomCode, kind, itemId);
}

export function joinRoomAsSpectator(connection: HubConnection, roomCode: string): Promise<SpectatorJoinResponseDto> {
  return connection.invoke<SpectatorJoinResponseDto>('JoinAsSpectator', roomCode);
}

export function leaveRoomSpectator(connection: HubConnection, roomCode: string): Promise<void> {
  return connection.invoke('LeaveSpectator', roomCode);
}
