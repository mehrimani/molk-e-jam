import type {
  AchievementClaimResponse,
  AchievementsResponse,
  DailyQuestsResponse,
  PinAchievementsResponse,
  QuestClaimResponse
} from '@molk/contracts';
import { t } from '@molk/i18n';
import { authedFetch } from '../../auth/api/authClient';

async function parseError(resp: Response, fallback: string): Promise<string> {
  try {
    const data = (await resp.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchDailyQuests(): Promise<DailyQuestsResponse> {
  const resp = await authedFetch('/api/quests');
  if (!resp.ok) {
    throw new Error(await parseError(resp, t('quests.errors.fetchDailyFailed')));
  }
  return (await resp.json()) as DailyQuestsResponse;
}

export async function rerollDailyQuest(questId: string): Promise<DailyQuestsResponse> {
  const resp = await authedFetch(`/api/quests/${encodeURIComponent(questId)}/reroll`, {
    method: 'POST'
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, t('quests.errors.rerollFailed')));
  }
  return (await resp.json()) as DailyQuestsResponse;
}

export async function claimDailyQuest(questId: string): Promise<QuestClaimResponse> {
  const resp = await authedFetch(`/api/quests/${encodeURIComponent(questId)}/claim`, {
    method: 'POST'
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, t('quests.errors.claimDailyFailed')));
  }
  return (await resp.json()) as QuestClaimResponse;
}

export async function fetchAchievements(): Promise<AchievementsResponse> {
  const resp = await authedFetch('/api/achievements');
  if (!resp.ok) {
    throw new Error(await parseError(resp, t('quests.errors.fetchAchievementsFailed')));
  }
  return (await resp.json()) as AchievementsResponse;
}

export async function claimAchievement(achievementId: string): Promise<AchievementClaimResponse> {
  const resp = await authedFetch(`/api/achievements/${encodeURIComponent(achievementId)}/claim`, {
    method: 'POST'
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, t('quests.errors.claimAchievementFailed')));
  }
  return (await resp.json()) as AchievementClaimResponse;
}

export async function pinAchievements(achievementIds: string[]): Promise<PinAchievementsResponse> {
  const resp = await authedFetch('/api/achievements/pin', {
    method: 'PUT',
    body: JSON.stringify({ achievementIds })
  });
  if (!resp.ok) {
    throw new Error(await parseError(resp, t('quests.errors.pinFailed')));
  }
  return (await resp.json()) as PinAchievementsResponse;
}
