import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr';
import type { MatchFoundEventDto, RankedQueueStatusDto } from '@molk/contracts';
import { getValidAccessToken } from './authClient';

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
  onMatchFound?: (evt: MatchFoundEventDto) => void;
}

export function bindPresenceQueueEvents(connection: HubConnection, handlers: PresenceQueueHandlers): () => void {
  if (handlers.onQueueStatusUpdated) {
    connection.on('QueueStatusUpdated', handlers.onQueueStatusUpdated);
  }
  if (handlers.onMatchFound) {
    connection.on('MatchFound', handlers.onMatchFound);
  }

  return () => {
    if (handlers.onQueueStatusUpdated) {
      connection.off('QueueStatusUpdated', handlers.onQueueStatusUpdated);
    }
    if (handlers.onMatchFound) {
      connection.off('MatchFound', handlers.onMatchFound);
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
