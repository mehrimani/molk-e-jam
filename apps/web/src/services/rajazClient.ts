import type { RajazCatalogResponse, UpdateRajazPinsResponse } from '@molk/contracts';
import { getValidAccessToken } from './authClient';
export { filterRajazVerses, normalizePersianSearchText } from './rajazSearch';

export async function fetchRajazCatalog(): Promise<RajazCatalogResponse> {
  const token = await getValidAccessToken();
  const res = await fetch('/api/rajaz', {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) {
    throw new Error(`بارگذاری کاتالوگ رجزخوانی ناموفق بود (${res.status})`);
  }
  return (await res.json()) as RajazCatalogResponse;
}

export async function updatePinnedRajaz(verseIds: string[]): Promise<UpdateRajazPinsResponse> {
  const token = await getValidAccessToken();
  const res = await fetch('/api/rajaz/pins', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ verseIds })
  });
  if (!res.ok) {
    let msg = `ذخیرهٔ ابیات سنجاق‌شده ناموفق بود (${res.status})`;
    try {
      const err = (await res.json()) as { error?: string };
      if (err?.error) msg = err.error;
    } catch {
      // ignore json parse error
    }
    throw new Error(msg);
  }
  return (await res.json()) as UpdateRajazPinsResponse;
}
