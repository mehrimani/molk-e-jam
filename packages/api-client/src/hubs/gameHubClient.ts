import {
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel
} from '@microsoft/signalr';
import type {
  BotTakeoverEvent,
  GameState,
  GuestHeroNoticeEventDto,
  JoinRoomResponseDto,
  MatchSummaryDto,
  PlayerIntent,
  RajazBroadcastEvent,
  RajazKind,
  SpectatorJoinResponseDto,
  TurnTimerEvent
} from '@molk/contracts';
import type { HttpClient } from '../httpClient.ts';
import { normalizeServerGameState } from '../normalize.ts';

export interface GameHubEventHandlers {
  onStateUpdated?: (state: GameState) => void;
  onTurnTimerStarted?: (evt: TurnTimerEvent) => void;
  onBotTakeoverActivated?: (evt: BotTakeoverEvent) => void;
  onMatchSummaryReady?: (summary: MatchSummaryDto) => void;
  onGuestHeroNotice?: (evt: GuestHeroNoticeEventDto) => void;
  onRajazBroadcast?: (evt: RajazBroadcastEvent) => void;
}

export function createGameHubFactory(http: HttpClient, hubPath = '/hubs/game') {
  function createConnection(): HubConnection {
    return new HubConnectionBuilder()
      .withUrl(http.resolveUrl(hubPath), {
        accessTokenFactory: () => http.getValidAccessToken()
      })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();
  }

  function bindEvents(connection: HubConnection, handlers: GameHubEventHandlers): () => void {
    const stateHandler = handlers.onStateUpdated
      ? (raw: unknown) => handlers.onStateUpdated?.(normalizeServerGameState(raw))
      : undefined;

    if (stateHandler) connection.on('StateUpdated', stateHandler);
    if (handlers.onTurnTimerStarted) connection.on('TurnTimerStarted', handlers.onTurnTimerStarted);
    if (handlers.onBotTakeoverActivated) {
      connection.on('BotTakeoverActivated', handlers.onBotTakeoverActivated);
    }
    if (handlers.onMatchSummaryReady) connection.on('MatchSummaryReady', handlers.onMatchSummaryReady);
    if (handlers.onGuestHeroNotice) connection.on('GuestHeroNotice', handlers.onGuestHeroNotice);
    if (handlers.onRajazBroadcast) connection.on('RajazBroadcast', handlers.onRajazBroadcast);

    return () => {
      if (stateHandler) connection.off('StateUpdated', stateHandler);
      if (handlers.onTurnTimerStarted) connection.off('TurnTimerStarted', handlers.onTurnTimerStarted);
      if (handlers.onBotTakeoverActivated) {
        connection.off('BotTakeoverActivated', handlers.onBotTakeoverActivated);
      }
      if (handlers.onMatchSummaryReady) connection.off('MatchSummaryReady', handlers.onMatchSummaryReady);
      if (handlers.onGuestHeroNotice) connection.off('GuestHeroNotice', handlers.onGuestHeroNotice);
      if (handlers.onRajazBroadcast) connection.off('RajazBroadcast', handlers.onRajazBroadcast);
    };
  }

  async function ensureConnected(connection: HubConnection): Promise<void> {
    if (connection.state === HubConnectionState.Disconnected) {
      await connection.start();
    }
  }

  return {
    createConnection,
    bindEvents,
    ensureConnected,
    joinRoom: async (
      connection: HubConnection,
      roomCode: string,
      playerName: string,
      tokenId: string
    ): Promise<JoinRoomResponseDto> => {
      await ensureConnected(connection);
      const res = await connection.invoke<JoinRoomResponseDto>('JoinRoom', roomCode, playerName, tokenId);
      return res.state ? { ...res, state: normalizeServerGameState(res.state) } : res;
    },
    sendIntent: (connection: HubConnection, roomCode: string, intent: PlayerIntent) =>
      connection.invoke<void>('SendIntent', roomCode, intent),
    reclaimControl: (connection: HubConnection, roomCode: string) =>
      connection.invoke<void>('ReclaimControl', roomCode),
    sendRajaz: (connection: HubConnection, roomCode: string, kind: RajazKind, itemId: string) =>
      connection.invoke<RajazBroadcastEvent>('SendRajaz', roomCode, kind, itemId),
    joinAsSpectator: async (
      connection: HubConnection,
      roomCode: string
    ): Promise<SpectatorJoinResponseDto> => {
      await ensureConnected(connection);
      const res = await connection.invoke<SpectatorJoinResponseDto>('JoinAsSpectator', roomCode);
      return res.state ? { ...res, state: normalizeServerGameState(res.state) } : res;
    },
    leaveSpectator: (connection: HubConnection, roomCode: string) =>
      connection.invoke<void>('LeaveSpectator', roomCode)
  };
}
