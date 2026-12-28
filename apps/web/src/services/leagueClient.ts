import type { LeaderboardResponseDto, LeagueStatusDto } from '@molk/contracts';
import { authedFetch } from './authClient';

export async function fetchMyLeague(): Promise<LeagueStatusDto> {
  const resp = await authedFetch('/api/league/me');
  if (!resp.ok) {
    throw new Error('خطا در دریافت وضعیت لیگِ شاهنشاهی');
  }
  return (await resp.json()) as LeagueStatusDto;
}

export async function fetchLeaderboard(limit = 10): Promise<LeaderboardResponseDto> {
  const resp = await fetch(`/api/leaderboard?limit=${encodeURIComponent(String(limit))}`);
  if (!resp.ok) {
    throw new Error('خطا در دریافت جدول ردهٔ پهلوانان');
  }
  return (await resp.json()) as LeaderboardResponseDto;
}
