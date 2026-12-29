import type {
  AchievementClaimResponse,
  AchievementsResponse,
  DailyQuestsResponse,
  PinAchievementsResponse,
  QuestClaimResponse
} from '@molk/contracts';
import { t } from '@molk/i18n';
import { authedFetch } from '../../auth/api/authClient';
import { readJsonOrThrow } from '../../../shared/api/httpClient';

export async function fetchDailyQuests(): Promise<DailyQuestsResponse> {
  const resp = await authedFetch('/api/quests');
  return readJsonOrThrow<DailyQuestsResponse>(resp, t('quests.errors.fetchDailyFailed'));
}

export async function rerollDailyQuest(questId: string): Promise<DailyQuestsResponse> {
  const resp = await authedFetch(`/api/quests/${encodeURIComponent(questId)}/reroll`, {
    method: 'POST'
  });
  return readJsonOrThrow<DailyQuestsResponse>(resp, t('quests.errors.rerollFailed'));
}

export async function claimDailyQuest(questId: string): Promise<QuestClaimResponse> {
  const resp = await authedFetch(`/api/quests/${encodeURIComponent(questId)}/claim`, {
    method: 'POST'
  });
  return readJsonOrThrow<QuestClaimResponse>(resp, t('quests.errors.claimDailyFailed'));
}

export async function fetchAchievements(): Promise<AchievementsResponse> {
  const resp = await authedFetch('/api/achievements');
  return readJsonOrThrow<AchievementsResponse>(resp, t('quests.errors.fetchAchievementsFailed'));
}

export async function claimAchievement(achievementId: string): Promise<AchievementClaimResponse> {
  const resp = await authedFetch(`/api/achievements/${encodeURIComponent(achievementId)}/claim`, {
    method: 'POST'
  });
  return readJsonOrThrow<AchievementClaimResponse>(resp, t('quests.errors.claimAchievementFailed'));
}

export async function pinAchievements(achievementIds: string[]): Promise<PinAchievementsResponse> {
  const resp = await authedFetch('/api/achievements/pin', {
    method: 'PUT',
    body: JSON.stringify({ achievementIds })
  });
  return readJsonOrThrow<PinAchievementsResponse>(resp, t('quests.errors.pinFailed'));
}
