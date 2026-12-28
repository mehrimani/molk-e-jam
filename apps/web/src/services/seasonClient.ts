import type {
  ClaimSeasonTierResponse,
  SeasonOverviewDto,
  SeasonTrack,
  UnlockRoyalPassResponse
} from '@molk/contracts';
import { authedFetch } from './authClient';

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
    throw new Error(await parseSeasonError(resp, 'خطا در دریافت اطلاعات گذرنامهٔ فصلی'));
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
    throw new Error(await parseSeasonError(resp, 'امکان دریافت جایزهٔ این پله وجود ندارد'));
  }
  return (await resp.json()) as ClaimSeasonTierResponse;
}

export async function unlockRoyalPass(): Promise<UnlockRoyalPassResponse> {
  const resp = await authedFetch('/api/season/royal-pass/unlock', {
    method: 'POST'
  });
  if (!resp.ok) {
    throw new Error(await parseSeasonError(resp, 'امکان فعال‌سازی پیمانِ شاهی وجود ندارد'));
  }
  return (await resp.json()) as UnlockRoyalPassResponse;
}
