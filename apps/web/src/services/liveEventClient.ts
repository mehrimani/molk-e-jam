import type {
  ActiveLiveEventResponse,
  ClaimEventMilestoneResponse,
  PlayLiveEventResponse
} from '@molk/contracts';
import type { TokenId } from '@molk/game-data';
import { authedFetch } from './authClient';
import { normalizeServerGameState } from './campaignClient';

async function parseLiveEventError(resp: Response, fallback: string): Promise<string> {
  try {
    const data = (await resp.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchActiveLiveEvent(): Promise<ActiveLiveEventResponse> {
  const resp = await authedFetch('/api/events/active');
  if (!resp.ok) {
    throw new Error(await parseLiveEventError(resp, 'خطا در دریافت رویداد حماسی فعال'));
  }
  return (await resp.json()) as ActiveLiveEventResponse;
}

export async function playLiveEvent(
  eventId: string,
  tokenId?: TokenId
): Promise<PlayLiveEventResponse> {
  const resp = await authedFetch(`/api/events/${encodeURIComponent(eventId)}/play`, {
    method: 'POST',
    body: JSON.stringify(tokenId ? { tokenId } : {})
  });
  if (!resp.ok) {
    throw new Error(await parseLiveEventError(resp, 'امکان ورود به رَزم رویداد وجود ندارد'));
  }
  const data = (await resp.json()) as PlayLiveEventResponse;
  return {
    ...data,
    state: normalizeServerGameState(data.state)
  };
}

export async function claimLiveEventMilestone(
  eventId: string,
  milestoneIndex: number
): Promise<ClaimEventMilestoneResponse> {
  const resp = await authedFetch(
    `/api/events/${encodeURIComponent(eventId)}/milestones/${milestoneIndex}/claim`,
    { method: 'POST' }
  );
  if (!resp.ok) {
    throw new Error(await parseLiveEventError(resp, 'امکان دریافت جایزهٔ این نقطهٔ عطف وجود ندارد'));
  }
  return (await resp.json()) as ClaimEventMilestoneResponse;
}
