import type { WalletCurrency, WalletLedgerResponse, WalletSnapshot } from '@molk/contracts';
import { authedFetch } from '../../auth/api/authClient';
import { t } from '@molk/i18n';

async function parseWalletError(resp: Response, fallback: string): Promise<string> {
  try {
    const data = (await resp.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchWallet(): Promise<WalletSnapshot> {
  const resp = await authedFetch('/api/wallet');
  if (!resp.ok) {
    throw new Error(await parseWalletError(resp, t('wallet.errors.fetchWallet')));
  }
  return (await resp.json()) as WalletSnapshot;
}

export async function fetchWalletTransactions(
  limit = 50,
  currency?: WalletCurrency
): Promise<WalletLedgerResponse> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (currency) params.set('currency', currency);
  const resp = await authedFetch(`/api/wallet/transactions?${params.toString()}`);
  if (!resp.ok) {
    throw new Error(await parseWalletError(resp, t('wallet.errors.fetchTransactions')));
  }
  return (await resp.json()) as WalletLedgerResponse;
}
