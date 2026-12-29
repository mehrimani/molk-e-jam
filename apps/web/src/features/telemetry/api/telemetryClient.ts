import type { HeroStatsResponseDto, WeeklyFarrahAnalyticsDto } from '@molk/contracts';
import { authedFetch } from '../../auth/api/authClient';
import { t } from '@molk/i18n';

export async function fetchHeroStats(): Promise<HeroStatsResponseDto> {
  const resp = await authedFetch('/api/heroes/stats');
  if (!resp.ok) {
    throw new Error(t('telemetry.errors.fetchHeroStats'));
  }
  return (await resp.json()) as HeroStatsResponseDto;
}

export async function fetchWeeklyFarrah(): Promise<WeeklyFarrahAnalyticsDto> {
  const resp = await authedFetch('/api/analytics/weekly-farrah');
  if (!resp.ok) {
    throw new Error(t('telemetry.errors.fetchWeeklyFarrah'));
  }
  return (await resp.json()) as WeeklyFarrahAnalyticsDto;
}
