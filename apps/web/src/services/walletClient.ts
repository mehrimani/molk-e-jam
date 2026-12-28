import type { WalletCurrency, WalletLedgerResponse, WalletSnapshot } from '@molk/contracts';
import { authedFetch } from './authClient';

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
    throw new Error(await parseWalletError(resp, 'خطا در دریافت موجودی کیف پول'));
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
    throw new Error(await parseWalletError(resp, 'خطا در دریافت دفتر کل تراکنش‌ها'));
  }
  return (await resp.json()) as WalletLedgerResponse;
}
