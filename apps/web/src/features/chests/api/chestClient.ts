import type {
  ChestOverviewDto,
  OpenChestResponseDto,
  PlayerChestDto,
  SpeedupChestResponseDto
} from '@molk/contracts';
import { t } from '@molk/i18n';
import { authedFetch } from '../../auth/api/authClient';
import { readJsonOrThrow } from '../../../shared/api/httpClient';

export async function fetchChests(): Promise<ChestOverviewDto> {
  const resp = await authedFetch('/api/chests');
  return readJsonOrThrow<ChestOverviewDto>(resp, t('chests.errors.fetchChests'));
}

export async function openFreeChest(): Promise<OpenChestResponseDto> {
  const resp = await authedFetch('/api/chests/free/open', { method: 'POST' });
  return readJsonOrThrow<OpenChestResponseDto>(resp, t('chests.errors.openFreeChest'));
}

export async function startVictoryChest(chestId: string): Promise<PlayerChestDto> {
  const resp = await authedFetch(`/api/chests/${encodeURIComponent(chestId)}/start`, { method: 'POST' });
  return readJsonOrThrow<PlayerChestDto>(resp, t('chests.errors.startVictoryChest'));
}

export async function openVictoryChest(chestId: string): Promise<OpenChestResponseDto> {
  const resp = await authedFetch(`/api/chests/${encodeURIComponent(chestId)}/open`, { method: 'POST' });
  return readJsonOrThrow<OpenChestResponseDto>(resp, t('chests.errors.openVictoryChest'));
}

export async function speedupVictoryChest(chestId: string): Promise<SpeedupChestResponseDto> {
  const resp = await authedFetch(`/api/chests/${encodeURIComponent(chestId)}/speedup`, { method: 'POST' });
  return readJsonOrThrow<SpeedupChestResponseDto>(resp, t('chests.errors.speedupVictoryChest'));
}
