import type {
  ActiveLiveEventResponse,
  ClaimEventMilestoneResponse,
  PlayLiveEventResponse
} from '@molk/contracts';
import type { TokenId } from '@molk/game-data';
import { t } from '@molk/i18n';
import { authedFetch } from '../../auth/api/authClient';
import { normalizeServerGameState } from '../../campaign/api/campaignClient';
import { readJsonOrThrow } from '../../../shared/api/httpClient';

export async function fetchActiveLiveEvent(): Promise<ActiveLiveEventResponse> {
  const resp = await authedFetch('/api/events/active');
  return readJsonOrThrow<ActiveLiveEventResponse>(resp, t('events.errors.fetchActive'));
}

export async function playLiveEvent(
  eventId: string,
  tokenId?: TokenId
): Promise<PlayLiveEventResponse> {
  const resp = await authedFetch(`/api/events/${encodeURIComponent(eventId)}/play`, {
    method: 'POST',
    body: JSON.stringify(tokenId ? { tokenId } : {})
  });
  const data = await readJsonOrThrow<PlayLiveEventResponse>(resp, t('events.errors.playEvent'));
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
  return readJsonOrThrow<ClaimEventMilestoneResponse>(resp, t('events.errors.claimMilestone'));
}
