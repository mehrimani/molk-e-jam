import { registerBazaarBridge, type BazaarSdkBridge } from './bazaarAdapter';
import { registerMyketBridge, type MyketSdkBridge } from './myketAdapter';
import { registerPlatformStoreBridge, type PlatformStoreBridge } from './storeAdapter';

export interface NativeBillingBridgeBundle {
  bazaar?: BazaarSdkBridge | null;
  myket?: MyketSdkBridge | null;
  platformStore?: PlatformStoreBridge | null;
}

/**
 * Single bootstrap hook invoked by the native build entrypoint once real store SDKs are linked.
 * Never registers mock or forged receipt bridges in production.
 */
export function registerNativePaymentBridges(bundle: NativeBillingBridgeBundle): void {
  if (bundle.bazaar !== undefined) registerBazaarBridge(bundle.bazaar);
  if (bundle.myket !== undefined) registerMyketBridge(bundle.myket);
  if (bundle.platformStore !== undefined) registerPlatformStoreBridge(bundle.platformStore);
}
