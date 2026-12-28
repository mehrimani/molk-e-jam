import type { DashboardSnapshotDto } from '@molk/contracts';
import { authedFetch } from './authClient';

async function parseDashboardError(resp: Response, fallback: string): Promise<string> {
  try {
    const data = (await resp.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchDashboardSnapshot(): Promise<DashboardSnapshotDto> {
  const resp = await authedFetch('/api/dashboard');
  if (!resp.ok) {
    throw new Error(await parseDashboardError(resp, 'خطا در بارگذاری تالار فرماندهی'));
  }
  return (await resp.json()) as DashboardSnapshotDto;
}
