import type {
  ChestOverviewDto,
  OpenChestResponseDto,
  PlayerChestDto,
  SpeedupChestResponseDto
} from '@molk/contracts';
import { authedFetch } from './authClient';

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
    throw new Error(await parseChestError(resp, 'خطا در دریافت وضعیت صندوق‌های گنج‌نامه'));
  }
  return (await resp.json()) as ChestOverviewDto;
}

export async function openFreeChest(): Promise<OpenChestResponseDto> {
  const resp = await authedFetch('/api/chests/free/open', { method: 'POST' });
  if (!resp.ok) {
    throw new Error(await parseChestError(resp, 'خطا در گشودن صندوقِ رایگانِ گنج‌نامه'));
  }
  return (await resp.json()) as OpenChestResponseDto;
}

export async function startVictoryChest(chestId: string): Promise<PlayerChestDto> {
  const resp = await authedFetch(`/api/chests/${encodeURIComponent(chestId)}/start`, { method: 'POST' });
  if (!resp.ok) {
    throw new Error(await parseChestError(resp, 'خطا در آغاز قفل‌گشایی صندوقِ پیروزی'));
  }
  return (await resp.json()) as PlayerChestDto;
}

export async function openVictoryChest(chestId: string): Promise<OpenChestResponseDto> {
  const resp = await authedFetch(`/api/chests/${encodeURIComponent(chestId)}/open`, { method: 'POST' });
  if (!resp.ok) {
    throw new Error(await parseChestError(resp, 'خطا در گشودن صندوقِ پیروزی'));
  }
  return (await resp.json()) as OpenChestResponseDto;
}

export async function speedupVictoryChest(chestId: string): Promise<SpeedupChestResponseDto> {
  const resp = await authedFetch(`/api/chests/${encodeURIComponent(chestId)}/speedup`, { method: 'POST' });
  if (!resp.ok) {
    throw new Error(await parseChestError(resp, 'خطا در تسریع صندوق با گوهرِ فَرّه'));
  }
  return (await resp.json()) as SpeedupChestResponseDto;
}
