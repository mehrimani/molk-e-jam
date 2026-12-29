import type { RajazCatalogResponse, UpdateRajazPinsResponse } from '@molk/contracts';
import { t } from '@molk/i18n';
import { getValidAccessToken } from '../../auth/api/authClient';
export { filterRajazVerses, normalizePersianSearchText } from '../lib/rajazSearch';

export async function fetchRajazCatalog(): Promise<RajazCatalogResponse> {
  const token = await getValidAccessToken();
  const res = await fetch('/api/rajaz', {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) {
    throw new Error(t('rajaz.errors.fetchFailed', { status: res.status }));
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
    let msg = t('rajaz.errors.savePinsFailedWithStatus', { status: res.status });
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
