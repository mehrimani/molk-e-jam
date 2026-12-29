import type {
  ActiveLiveEventResponse,
  CampaignOverview,
  CampaignStartResponse,
  ChestOverviewDto,
  ClaimEventMilestoneResponse,
  DashboardSnapshotDto,
  OpenChestResponseDto,
  PlayerChestDto,
  PlayLiveEventResponse,
  SpeedupChestResponseDto,
  TokenId
} from '@molk/contracts';
import type { HttpClient } from '../httpClient.ts';
import { normalizeServerGameState } from '../normalize.ts';

export function createDashboardClient(http: HttpClient) {
  return {
    fetchDashboard: () =>
      http.apiJson<DashboardSnapshotDto>('/api/dashboard', {
        fallbackKey: 'dashboard.api.loadError'
      })
  };
}

export function createCampaignClient(http: HttpClient) {
  return {
    fetchOverview: () =>
      http.apiJson<CampaignOverview>('/api/campaign', {
        fallbackKey: 'campaign.errors.fetchOverview'
      }),

    async startChapter(chapter: number, tokenId?: TokenId): Promise<CampaignStartResponse> {
      const data = await http.apiJson<CampaignStartResponse>(`/api/campaign/${chapter}/start`, {
        method: 'POST',
        body: JSON.stringify(tokenId ? { tokenId } : {}),
        fallbackKey: 'campaign.errors.startChapter'
      });
      return { ...data, state: normalizeServerGameState(data.state) };
    }
  };
}

export function createChestClient(http: HttpClient) {
  return {
    fetchChests: () =>
      http.apiJson<ChestOverviewDto>('/api/chests', {
        fallbackKey: 'chests.errors.fetchChests'
      }),
    openFreeChest: () =>
      http.apiJson<OpenChestResponseDto>('/api/chests/free/open', {
        method: 'POST',
        fallbackKey: 'chests.errors.openFreeChest'
      }),
    startVictoryChest: (chestId: string) =>
      http.apiJson<PlayerChestDto>(`/api/chests/${encodeURIComponent(chestId)}/start`, {
        method: 'POST',
        fallbackKey: 'chests.errors.startVictoryChest'
      }),
    openVictoryChest: (chestId: string) =>
      http.apiJson<OpenChestResponseDto>(`/api/chests/${encodeURIComponent(chestId)}/open`, {
        method: 'POST',
        fallbackKey: 'chests.errors.openVictoryChest'
      }),
    speedupVictoryChest: (chestId: string) =>
      http.apiJson<SpeedupChestResponseDto>(`/api/chests/${encodeURIComponent(chestId)}/speedup`, {
        method: 'POST',
        fallbackKey: 'chests.errors.speedupVictoryChest'
      })
  };
}

export function createEventsClient(http: HttpClient) {
  return {
    fetchActive: () =>
      http.apiJson<ActiveLiveEventResponse>('/api/events/active', {
        fallbackKey: 'events.errors.fetchActive'
      }),

    async playEvent(eventId: string, tokenId?: TokenId): Promise<PlayLiveEventResponse> {
      const data = await http.apiJson<PlayLiveEventResponse>(
        `/api/events/${encodeURIComponent(eventId)}/play`,
        {
          method: 'POST',
          body: JSON.stringify(tokenId ? { tokenId } : {}),
          fallbackKey: 'events.errors.playEvent'
        }
      );
      return { ...data, state: normalizeServerGameState(data.state) };
    },

    claimMilestone: (eventId: string, milestoneIndex: number) =>
      http.apiJson<ClaimEventMilestoneResponse>(
        `/api/events/${encodeURIComponent(eventId)}/milestones/${milestoneIndex}/claim`,
        {
          method: 'POST',
          fallbackKey: 'events.errors.claimMilestone'
        }
      )
  };
}
