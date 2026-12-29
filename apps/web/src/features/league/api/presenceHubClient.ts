import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr';
import type {
  FriendPresenceChangedEventDto,
  MatchFoundEventDto,
  MatchInviteEventDto,
  NotificationReceivedEventDto,
  RankedQueueStatusDto
} from '@molk/contracts';
import { getValidAccessToken } from '../../auth/api/authClient';

export function createAuthenticatedPresenceHubConnection(hubUrl = '/hubs/presence'): HubConnection {
  return new HubConnectionBuilder()
    .withUrl(hubUrl, {
      accessTokenFactory: () => getValidAccessToken()
    })
    .withAutomaticReconnect()
    .configureLogging(LogLevel.Warning)
    .build();
}

export interface PresenceQueueHandlers {
  onQueueStatusUpdated?: (status: RankedQueueStatusDto) => void;
  onQuickMatchQueueStatusUpdated?: (status: RankedQueueStatusDto) => void;
  onMatchFound?: (evt: MatchFoundEventDto) => void;
  onNotificationReceived?: (evt: NotificationReceivedEventDto) => void;
  onMatchInviteReceived?: (evt: MatchInviteEventDto) => void;
  onFriendPresenceChanged?: (evt: FriendPresenceChangedEventDto) => void;
}

export function bindPresenceQueueEvents(connection: HubConnection, handlers: PresenceQueueHandlers): () => void {
  if (handlers.onQueueStatusUpdated) {
    connection.on('QueueStatusUpdated', handlers.onQueueStatusUpdated);
  }
  if (handlers.onQuickMatchQueueStatusUpdated) {
    connection.on('QuickMatchQueueStatusUpdated', handlers.onQuickMatchQueueStatusUpdated);
  }
  if (handlers.onMatchFound) {
    connection.on('MatchFound', handlers.onMatchFound);
  }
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
    if (handlers.onMatchFound) {
      connection.off('MatchFound', handlers.onMatchFound);
    }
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

export async function ensurePresenceConnected(connection: HubConnection): Promise<void> {
  if (connection.state === HubConnectionState.Disconnected) {
    await connection.start();
  }
}

export async function joinRankedSoloQueue(
  connection: HubConnection,
  tokenId?: string
): Promise<RankedQueueStatusDto> {
  await ensurePresenceConnected(connection);
  return connection.invoke<RankedQueueStatusDto>('JoinRankedQueue', tokenId ?? null, null);
}

export async function leaveRankedSoloQueue(connection: HubConnection): Promise<RankedQueueStatusDto> {
  await ensurePresenceConnected(connection);
  return connection.invoke<RankedQueueStatusDto>('LeaveRankedQueue');
}

export async function joinQuickMatchQueue(
  connection: HubConnection,
  tokenId?: string
): Promise<RankedQueueStatusDto> {
  await ensurePresenceConnected(connection);
  return connection.invoke<RankedQueueStatusDto>('JoinQuickMatchQueue', tokenId ?? null);
}

export async function leaveQuickMatchQueue(connection: HubConnection): Promise<RankedQueueStatusDto> {
  await ensurePresenceConnected(connection);
  return connection.invoke<RankedQueueStatusDto>('LeaveQuickMatchQueue');
}

export async function sendMatchInvite(
  connection: HubConnection,
  targetUserId: string,
  roomCode: string
): Promise<MatchInviteEventDto> {
  await ensurePresenceConnected(connection);
  return connection.invoke<MatchInviteEventDto>('SendMatchInvite', targetUserId, roomCode);
}
