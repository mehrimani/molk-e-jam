import { createHttpClient } from './httpClient.ts';
import type { ApiClientConfig } from './types.ts';
import { createAuthClient } from './clients/authClient.ts';
import {
  createCampaignClient,
  createChestClient,
  createDashboardClient,
  createEventsClient
} from './clients/gameplayClients.ts';
import {
  createLeagueClient,
  createMarketClient,
  createQuestsClient,
  createSeasonClient,
  createTelemetryClient,
  createTreasuryClient,
  createWalletClient
} from './clients/metaClients.ts';
import { createRajazClient, createSocialClient } from './clients/socialClients.ts';
import { createGameHubFactory } from './hubs/gameHubClient.ts';
import { createPresenceHubFactory } from './hubs/presenceHubClient.ts';

export * from './types.ts';
export * from './httpClient.ts';
export * from './normalize.ts';
export type { GameHubEventHandlers } from './hubs/gameHubClient.ts';
export type { PresenceHubEventHandlers } from './hubs/presenceHubClient.ts';

export function createMolkApiClient(config: ApiClientConfig) {
  const http = createHttpClient(config);

  return {
    http,
    auth: createAuthClient(http),
    dashboard: createDashboardClient(http),
    campaign: createCampaignClient(http),
    chests: createChestClient(http),
    events: createEventsClient(http),
    league: createLeagueClient(http),
    market: createMarketClient(http),
    quests: createQuestsClient(http),
    season: createSeasonClient(http),
    treasury: createTreasuryClient(http),
    wallet: createWalletClient(http),
    telemetry: createTelemetryClient(http),
    rajaz: createRajazClient(http),
    social: createSocialClient(http),
    gameHub: createGameHubFactory(http),
    presenceHub: createPresenceHubFactory(http)
  };
}

export type MolkApiClient = ReturnType<typeof createMolkApiClient>;
