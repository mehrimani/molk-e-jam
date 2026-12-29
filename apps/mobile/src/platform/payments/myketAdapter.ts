import { PaymentProviders } from '@molk/contracts';
import type { NativePaymentAdapter, StorePurchaseRequest, StorePurchaseResult } from './types.ts';

export interface MyketSdkBridge {
  isBillingAvailable(): Promise<boolean>;
  launchPurchase(skuId: string, payload: string): Promise<StorePurchaseResult>;
}

let registeredBridge: MyketSdkBridge | null = null;

export function registerMyketBridge(bridge: MyketSdkBridge | null): void {
  registeredBridge = bridge;
}

export const myketAdapter: NativePaymentAdapter = {
  provider: PaymentProviders.Myket,
  async isAvailable(): Promise<boolean> {
    if (!registeredBridge) return false;
    return registeredBridge.isBillingAvailable();
  },
  async purchase(request: StorePurchaseRequest): Promise<StorePurchaseResult> {
    if (!registeredBridge) return { status: 'unavailable' };
    return registeredBridge.launchPurchase(request.skuId, request.checkoutToken);
  }
};
