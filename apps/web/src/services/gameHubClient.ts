import { HubConnection, HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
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
