import type { DashboardSnapshotDto } from '@molk/contracts';
import { t } from '@molk/i18n';
import { authedFetch } from '../../auth/api/authClient';
import { readJsonOrThrow } from '../../../shared/api/httpClient';

export async function fetchDashboardSnapshot(): Promise<DashboardSnapshotDto> {
  const resp = await authedFetch('/api/dashboard');
  return readJsonOrThrow<DashboardSnapshotDto>(resp, t('dashboard.api.loadError'));
}
