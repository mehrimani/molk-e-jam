import { HubConnection, HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import type { BotTakeoverEvent, MatchSummaryDto, SpectatorJoinResponseDto, TurnTimerEvent } from '@molk/contracts';
import { getValidAccessToken } from './authClient';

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
  };
}

export function reclaimMatchControl(connection: HubConnection, roomCode: string): Promise<void> {
  return connection.invoke('ReclaimControl', roomCode);
}

export function joinRoomAsSpectator(connection: HubConnection, roomCode: string): Promise<SpectatorJoinResponseDto> {
  return connection.invoke<SpectatorJoinResponseDto>('JoinAsSpectator', roomCode);
}

export function leaveRoomSpectator(connection: HubConnection, roomCode: string): Promise<void> {
  return connection.invoke('LeaveSpectator', roomCode);
}
