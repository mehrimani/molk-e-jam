import { PaymentProviders, type PaymentProvider } from '@molk/contracts';
import { bazaarAdapter } from './bazaarAdapter.ts';
import { myketAdapter } from './myketAdapter.ts';
import { appleStoreKitAdapter, googlePlayAdapter } from './storeAdapter.ts';
import type { NativePaymentAdapter } from './types.ts';

const ADAPTERS = new Map<PaymentProvider, NativePaymentAdapter>([
  [PaymentProviders.Cafebazaar, bazaarAdapter],
  [PaymentProviders.Myket, myketAdapter],
  [PaymentProviders.GooglePlay, googlePlayAdapter],
  [PaymentProviders.AppleStorekit, appleStoreKitAdapter]
]);

export function getPaymentAdapter(provider: PaymentProvider): NativePaymentAdapter | undefined {
  return ADAPTERS.get(provider);
}

export function getSupportedNativeProviders(): PaymentProvider[] {
  return Array.from(ADAPTERS.keys());
}
