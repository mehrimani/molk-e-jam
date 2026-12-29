import {
  PaymentCurrencies,
  PaymentProviders,
  type PaymentCurrency,
  type PaymentProvider
} from '@molk/contracts';
import { t, type TranslationKey } from '@molk/i18n';
import { formatFaBalance } from '../../shared/lib/persianFormat.ts';
import { getStoreCurrencyForProvider } from './storeAdapter.ts';

export type NativePaymentProvider =
  | typeof PaymentProviders.Cafebazaar
  | typeof PaymentProviders.Myket
  | typeof PaymentProviders.GooglePlay
  | typeof PaymentProviders.AppleStorekit;

export type IapOutcome =
  | 'guest_required'
  | 'unavailable'
  | 'cancelled'
  | 'verify_failed'
  | 'success';

const NATIVE_FLAVOR_MAP = new Map<string, NativePaymentProvider>([
  [PaymentProviders.Cafebazaar, PaymentProviders.Cafebazaar],
  [PaymentProviders.Myket, PaymentProviders.Myket],
  [PaymentProviders.GooglePlay, PaymentProviders.GooglePlay],
  [PaymentProviders.AppleStorekit, PaymentProviders.AppleStorekit]
]);

const IAP_OUTCOME_MESSAGE_KEYS: Record<IapOutcome, TranslationKey> = {
  guest_required: 'mobile.market.guestRequired',
  unavailable: 'mobile.market.paymentUnavailable',
  cancelled: 'mobile.market.paymentCancelled',
  verify_failed: 'mobile.market.paymentVerifyFailed',
  success: 'mobile.market.paymentSuccess'
};

export function resolveDefaultPaymentProvider(
  flavorEnv: string | undefined | null,
  platformOs: string
): PaymentProvider {
  const normalized = typeof flavorEnv === 'string' ? flavorEnv.trim().toLowerCase() : '';
  const matched = NATIVE_FLAVOR_MAP.get(normalized);
  if (matched) return matched;
  return platformOs === 'ios' ? PaymentProviders.AppleStorekit : PaymentProviders.Cafebazaar;
}

export function resolveFlavorCurrency(
  flavorEnv: string | undefined | null,
  platformOs: string
): PaymentCurrency {
  return getStoreCurrencyForProvider(resolveDefaultPaymentProvider(flavorEnv, platformOs));
}

export function mapIapOutcomeToMessageKey(outcome: IapOutcome): TranslationKey {
  return IAP_OUTCOME_MESSAGE_KEYS[outcome];
}

export function formatStoreOfferPrice(
  currency: PaymentCurrency,
  priceIrr: number,
  priceUsd: number
): string {
  if (currency === PaymentCurrencies.USD) {
    return t('mobile.market.priceUsd', { amount: priceUsd.toFixed(2) });
  }
  return t('mobile.market.priceIrr', { amount: formatFaBalance(priceIrr) });
}
