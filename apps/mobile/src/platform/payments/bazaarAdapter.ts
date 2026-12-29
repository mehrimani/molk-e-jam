import { PaymentProviders } from '@molk/contracts';
import type { NativePaymentAdapter, StorePurchaseRequest, StorePurchaseResult } from './types.ts';

export interface BazaarSdkBridge {
  isBillingAvailable(): Promise<boolean>;
  launchPurchase(skuId: string, payload: string): Promise<StorePurchaseResult>;
}

let registeredBridge: BazaarSdkBridge | null = null;

export function registerBazaarBridge(bridge: BazaarSdkBridge | null): void {
  registeredBridge = bridge;
}

export const bazaarAdapter: NativePaymentAdapter = {
  provider: PaymentProviders.Cafebazaar,
  async isAvailable(): Promise<boolean> {
    if (!registeredBridge) return false;
    return registeredBridge.isBillingAvailable();
  },
  async purchase(request: StorePurchaseRequest): Promise<StorePurchaseResult> {
    if (!registeredBridge) return { status: 'unavailable' };
    return registeredBridge.launchPurchase(request.skuId, request.checkoutToken);
  }
};
