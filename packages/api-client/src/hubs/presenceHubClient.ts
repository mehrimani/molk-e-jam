import {
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel
} from '@microsoft/signalr';
import type {
  FriendPresenceChangedEventDto,
  MatchFoundEventDto,
  MatchInviteEventDto,
  NotificationReceivedEventDto,
  RankedQueueStatusDto
} from '@molk/contracts';
import type { HttpClient } from '../httpClient.ts';

export interface PresenceHubEventHandlers {
  onQueueStatusUpdated?: (status: RankedQueueStatusDto) => void;
  onQuickMatchQueueStatusUpdated?: (status: RankedQueueStatusDto) => void;
  onMatchFound?: (evt: MatchFoundEventDto) => void;
  onNotificationReceived?: (evt: NotificationReceivedEventDto) => void;
  onMatchInviteReceived?: (evt: MatchInviteEventDto) => void;
  onFriendPresenceChanged?: (evt: FriendPresenceChangedEventDto) => void;
}

export function createPresenceHubFactory(http: HttpClient, hubPath = '/hubs/presence') {
  function createConnection(): HubConnection {
    return new HubConnectionBuilder()
      .withUrl(http.resolveUrl(hubPath), {
        accessTokenFactory: () => http.getValidAccessToken()
      })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();
  }

  function bindEvents(connection: HubConnection, handlers: PresenceHubEventHandlers): () => void {
    if (handlers.onQueueStatusUpdated) {
      connection.on('QueueStatusUpdated', handlers.onQueueStatusUpdated);
    }
    if (handlers.onQuickMatchQueueStatusUpdated) {
      connection.on('QuickMatchQueueStatusUpdated', handlers.onQuickMatchQueueStatusUpdated);
    }
    if (handlers.onMatchFound) connection.on('MatchFound', handlers.onMatchFound);
    if (handlers.onNotificationReceived) {
      connection.on('NotificationReceived', handlers.onNotificationReceived);
    }
    if (handlers.onMatchInviteReceived) {
      connection.on('MatchInviteReceived', handlers.onMatchInviteReceived);
    }
    if (handlers.onFriendPresenceChanged) {
      connection.on('FriendPresenceChanged', handlers.onFriendPresenceChanged);
    }

    return () => {
      if (handlers.onQueueStatusUpdated) {
        connection.off('QueueStatusUpdated', handlers.onQueueStatusUpdated);
      }
      if (handlers.onQuickMatchQueueStatusUpdated) {
        connection.off('QuickMatchQueueStatusUpdated', handlers.onQuickMatchQueueStatusUpdated);
      }
      if (handlers.onMatchFound) connection.off('MatchFound', handlers.onMatchFound);
      if (handlers.onNotificationReceived) {
        connection.off('NotificationReceived', handlers.onNotificationReceived);
      }
      if (handlers.onMatchInviteReceived) {
        connection.off('MatchInviteReceived', handlers.onMatchInviteReceived);
      }
      if (handlers.onFriendPresenceChanged) {
        connection.off('FriendPresenceChanged', handlers.onFriendPresenceChanged);
      }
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
    joinRankedQueue: async (connection: HubConnection, tokenId?: string) => {
      await ensureConnected(connection);
      return connection.invoke<RankedQueueStatusDto>('JoinRankedQueue', tokenId ?? null, null);
    },
    leaveRankedQueue: async (connection: HubConnection) => {
      await ensureConnected(connection);
      return connection.invoke<RankedQueueStatusDto>('LeaveRankedQueue');
    },
    joinQuickMatchQueue: async (connection: HubConnection, tokenId?: string) => {
      await ensureConnected(connection);
      return connection.invoke<RankedQueueStatusDto>('JoinQuickMatchQueue', tokenId ?? null);
    },
    leaveQuickMatchQueue: async (connection: HubConnection) => {
      await ensureConnected(connection);
      return connection.invoke<RankedQueueStatusDto>('LeaveQuickMatchQueue');
    },
    sendMatchInvite: async (connection: HubConnection, targetUserId: string, roomCode: string) => {
      await ensureConnected(connection);
      return connection.invoke<MatchInviteEventDto>('SendMatchInvite', targetUserId, roomCode);
    }
  };
}
