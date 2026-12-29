import type {
  ClaimSeasonTierResponse,
  SeasonOverviewDto,
  SeasonTrack,
  UnlockRoyalPassResponse
} from '@molk/contracts';
import { t } from '@molk/i18n';
import { authedFetch } from '../../auth/api/authClient';

async function parseSeasonError(resp: Response, fallback: string): Promise<string> {
  try {
    const data = (await resp.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchCurrentSeason(): Promise<SeasonOverviewDto> {
  const resp = await authedFetch('/api/season/current');
  if (!resp.ok) {
    throw new Error(await parseSeasonError(resp, t('season.errors.fetchFailed')));
  }
  return (await resp.json()) as SeasonOverviewDto;
}

export async function claimSeasonTier(
  tier: number,
  track: SeasonTrack
): Promise<ClaimSeasonTierResponse> {
  const resp = await authedFetch(`/api/season/claim/${tier}`, {
    method: 'POST',
    body: JSON.stringify({ track })
  });
  if (!resp.ok) {
    throw new Error(await parseSeasonError(resp, t('season.errors.claimUnavailable')));
  }
  return (await resp.json()) as ClaimSeasonTierResponse;
}

export async function unlockRoyalPass(): Promise<UnlockRoyalPassResponse> {
  const resp = await authedFetch('/api/season/royal-pass/unlock', {
    method: 'POST'
  });
  if (!resp.ok) {
    throw new Error(await parseSeasonError(resp, t('season.errors.unlockUnavailable')));
  }
  return (await resp.json()) as UnlockRoyalPassResponse;
}
