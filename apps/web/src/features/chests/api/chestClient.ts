import type {
  ChestOverviewDto,
  OpenChestResponseDto,
  PlayerChestDto,
  SpeedupChestResponseDto
} from '@molk/contracts';
import { authedFetch } from '../../auth/api/authClient';
import { t } from '@molk/i18n';

async function parseChestError(resp: Response, fallback: string): Promise<string> {
  try {
    const data = (await resp.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchChests(): Promise<ChestOverviewDto> {
  const resp = await authedFetch('/api/chests');
  if (!resp.ok) {
    throw new Error(await parseChestError(resp, t('chests.errors.fetchChests')));
  }
  return (await resp.json()) as ChestOverviewDto;
}

export async function openFreeChest(): Promise<OpenChestResponseDto> {
  const resp = await authedFetch('/api/chests/free/open', { method: 'POST' });
  if (!resp.ok) {
    throw new Error(await parseChestError(resp, t('chests.errors.openFreeChest')));
  }
  return (await resp.json()) as OpenChestResponseDto;
}

export async function startVictoryChest(chestId: string): Promise<PlayerChestDto> {
  const resp = await authedFetch(`/api/chests/${encodeURIComponent(chestId)}/start`, { method: 'POST' });
  if (!resp.ok) {
    throw new Error(await parseChestError(resp, t('chests.errors.startVictoryChest')));
  }
  return (await resp.json()) as PlayerChestDto;
}

export async function openVictoryChest(chestId: string): Promise<OpenChestResponseDto> {
  const resp = await authedFetch(`/api/chests/${encodeURIComponent(chestId)}/open`, { method: 'POST' });
  if (!resp.ok) {
    throw new Error(await parseChestError(resp, t('chests.errors.openVictoryChest')));
  }
  return (await resp.json()) as OpenChestResponseDto;
}

export async function speedupVictoryChest(chestId: string): Promise<SpeedupChestResponseDto> {
  const resp = await authedFetch(`/api/chests/${encodeURIComponent(chestId)}/speedup`, { method: 'POST' });
  if (!resp.ok) {
    throw new Error(await parseChestError(resp, t('chests.errors.speedupVictoryChest')));
  }
  return (await resp.json()) as SpeedupChestResponseDto;
}
