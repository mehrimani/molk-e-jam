import type { LeaderboardResponseDto, LeagueStatusDto } from '@molk/contracts';
import { authedFetch } from '../../auth/api/authClient';
import { t } from '@molk/i18n';

export async function fetchMyLeague(): Promise<LeagueStatusDto> {
  const resp = await authedFetch('/api/league/me');
  if (!resp.ok) {
    throw new Error(t('league.errors.fetchMyLeague'));
  }
  return (await resp.json()) as LeagueStatusDto;
}

export async function fetchLeaderboard(limit = 10): Promise<LeaderboardResponseDto> {
  const resp = await fetch(`/api/leaderboard?limit=${encodeURIComponent(String(limit))}`);
  if (!resp.ok) {
    throw new Error(t('league.errors.fetchLeaderboard'));
  }
  return (await resp.json()) as LeaderboardResponseDto;
}
