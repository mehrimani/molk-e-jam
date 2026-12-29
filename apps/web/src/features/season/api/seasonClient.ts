import type {
  ClaimSeasonTierResponse,
  SeasonOverviewDto,
  SeasonTrack,
  UnlockRoyalPassResponse
} from '@molk/contracts';
import { t } from '@molk/i18n';
import { authedFetch } from '../../auth/api/authClient';
import { readJsonOrThrow } from '../../../shared/api/httpClient';

export async function fetchCurrentSeason(): Promise<SeasonOverviewDto> {
  const resp = await authedFetch('/api/season/current');
  return readJsonOrThrow<SeasonOverviewDto>(resp, t('season.errors.fetchFailed'));
}

export async function claimSeasonTier(
  tier: number,
  track: SeasonTrack
): Promise<ClaimSeasonTierResponse> {
  const resp = await authedFetch(`/api/season/claim/${tier}`, {
    method: 'POST',
    body: JSON.stringify({ track })
  });
  return readJsonOrThrow<ClaimSeasonTierResponse>(resp, t('season.errors.claimUnavailable'));
}

export async function unlockRoyalPass(): Promise<UnlockRoyalPassResponse> {
  const resp = await authedFetch('/api/season/royal-pass/unlock', {
    method: 'POST'
  });
  return readJsonOrThrow<UnlockRoyalPassResponse>(resp, t('season.errors.unlockUnavailable'));
}
