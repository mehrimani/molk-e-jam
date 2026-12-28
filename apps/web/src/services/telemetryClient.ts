import type { HeroStatsResponseDto, WeeklyFarrahAnalyticsDto } from '@molk/contracts';
import { authedFetch } from './authClient';

export async function fetchHeroStats(): Promise<HeroStatsResponseDto> {
  const resp = await authedFetch('/api/heroes/stats');
  if (!resp.ok) {
    throw new Error('خطا در دریافت ویژگی‌های پهلوانان');
  }
  return (await resp.json()) as HeroStatsResponseDto;
}

export async function fetchWeeklyFarrah(): Promise<WeeklyFarrahAnalyticsDto> {
  const resp = await authedFetch('/api/analytics/weekly-farrah');
  if (!resp.ok) {
    throw new Error('خطا در دریافت نمودار فَرّهِ هفتگی');
  }
  return (await resp.json()) as WeeklyFarrahAnalyticsDto;
}
