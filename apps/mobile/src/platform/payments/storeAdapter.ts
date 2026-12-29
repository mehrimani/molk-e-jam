import { PaymentProviders, type PaymentProvider } from '@molk/contracts';
import type { NativePaymentAdapter, StorePurchaseRequest, StorePurchaseResult } from './types.ts';

export interface PlatformStoreBridge {
  readonly provider: typeof PaymentProviders.GooglePlay | typeof PaymentProviders.AppleStorekit;
  isBillingAvailable(): Promise<boolean>;
  launchPurchase(skuId: string, payload: string): Promise<StorePurchaseResult>;
}

let registeredBridge: PlatformStoreBridge | null = null;

export function registerPlatformStoreBridge(bridge: PlatformStoreBridge | null): void {
  registeredBridge = bridge;
}

export function createStoreAdapter(
  provider: typeof PaymentProviders.GooglePlay | typeof PaymentProviders.AppleStorekit
): NativePaymentAdapter {
  return {
    provider,
    async isAvailable(): Promise<boolean> {
      if (!registeredBridge || registeredBridge.provider !== provider) return false;
      return registeredBridge.isBillingAvailable();
    },
    async purchase(request: StorePurchaseRequest): Promise<StorePurchaseResult> {
      if (!registeredBridge || registeredBridge.provider !== provider) {
        return { status: 'unavailable' };
      }
      return registeredBridge.launchPurchase(request.skuId, request.checkoutToken);
    }
  };
}

export const googlePlayAdapter = createStoreAdapter(PaymentProviders.GooglePlay);
export const appleStoreKitAdapter = createStoreAdapter(PaymentProviders.AppleStorekit);

export function getStoreCurrencyForProvider(provider: PaymentProvider): 'IRR' | 'USD' {
  if (
    provider === PaymentProviders.Cafebazaar ||
    provider === PaymentProviders.Myket ||
    provider === PaymentProviders.Zarinpal
  ) {
    return 'IRR';
  }
  return 'USD';
}
