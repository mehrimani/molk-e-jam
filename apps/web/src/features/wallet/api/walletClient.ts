import type { WalletCurrency, WalletLedgerResponse, WalletSnapshot } from '@molk/contracts';
import { t } from '@molk/i18n';
import { authedFetch } from '../../auth/api/authClient';
import { readJsonOrThrow } from '../../../shared/api/httpClient';

export async function fetchWallet(): Promise<WalletSnapshot> {
  const resp = await authedFetch('/api/wallet');
  return readJsonOrThrow<WalletSnapshot>(resp, t('wallet.errors.fetchWallet'));
}

export async function fetchWalletTransactions(
  limit = 50,
  currency?: WalletCurrency
): Promise<WalletLedgerResponse> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (currency) params.set('currency', currency);
  const resp = await authedFetch(`/api/wallet/transactions?${params.toString()}`);
  return readJsonOrThrow<WalletLedgerResponse>(resp, t('wallet.errors.fetchTransactions'));
}
