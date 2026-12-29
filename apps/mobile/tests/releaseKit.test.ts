import test from 'node:test';
import assert from 'node:assert/strict';
import { PaymentProviders } from '@molk/contracts';
import {
  formatStoreOfferPrice,
  mapIapOutcomeToMessageKey,
  resolveDefaultPaymentProvider,
  resolveFlavorCurrency
} from '../src/platform/payments/paymentFlavor.ts';
import {
  hasPushTokenTransport,
  registerDevicePushToken,
  registerPushTokenTransport,
  unregisterDevicePushToken,
  type PushTokenPlatform,
  type PushTokenTransport
} from '../src/platform/pushTokenClient.ts';

test('resolveDefaultPaymentProvider respects EXPO_PUBLIC_PAYMENT_PROVIDER and falls back safely per platform', () => {
  assert.equal(resolveDefaultPaymentProvider('cafebazaar', 'android'), PaymentProviders.Cafebazaar);
  assert.equal(resolveDefaultPaymentProvider('myket', 'android'), PaymentProviders.Myket);
  assert.equal(resolveDefaultPaymentProvider('google_play', 'android'), PaymentProviders.GooglePlay);
  assert.equal(resolveDefaultPaymentProvider('apple_storekit', 'ios'), PaymentProviders.AppleStorekit);
  assert.equal(resolveDefaultPaymentProvider('  MYKET  ', 'android'), PaymentProviders.Myket);

  // Platform defaults when env is empty or invalid
  assert.equal(resolveDefaultPaymentProvider(undefined, 'android'), PaymentProviders.Cafebazaar);
  assert.equal(resolveDefaultPaymentProvider('', 'android'), PaymentProviders.Cafebazaar);
  assert.equal(resolveDefaultPaymentProvider('unknown_store', 'android'), PaymentProviders.Cafebazaar);
  assert.equal(resolveDefaultPaymentProvider('zarinpal', 'android'), PaymentProviders.Cafebazaar);
  assert.equal(resolveDefaultPaymentProvider(undefined, 'ios'), PaymentProviders.AppleStorekit);
  assert.equal(resolveDefaultPaymentProvider('invalid', 'ios'), PaymentProviders.AppleStorekit);
  assert.equal(resolveDefaultPaymentProvider(null, 'web'), PaymentProviders.Cafebazaar);
});

test('resolveFlavorCurrency matches resolved native provider to IRR or USD', () => {
  assert.equal(resolveFlavorCurrency('cafebazaar', 'android'), 'IRR');
  assert.equal(resolveFlavorCurrency('myket', 'android'), 'IRR');
  assert.equal(resolveFlavorCurrency('google_play', 'android'), 'USD');
  assert.equal(resolveFlavorCurrency('apple_storekit', 'ios'), 'USD');
  assert.equal(resolveFlavorCurrency(undefined, 'android'), 'IRR');
  assert.equal(resolveFlavorCurrency(undefined, 'ios'), 'USD');
  assert.equal(resolveFlavorCurrency('bogus', 'ios'), 'USD');
});

test('mapIapOutcomeToMessageKey returns distinct i18n keys for every IAP outcome', () => {
  const keys = {
    guest_required: mapIapOutcomeToMessageKey('guest_required'),
    unavailable: mapIapOutcomeToMessageKey('unavailable'),
    cancelled: mapIapOutcomeToMessageKey('cancelled'),
    verify_failed: mapIapOutcomeToMessageKey('verify_failed'),
    success: mapIapOutcomeToMessageKey('success')
  };

  assert.equal(keys.guest_required, 'mobile.market.guestRequired');
  assert.equal(keys.unavailable, 'mobile.market.paymentUnavailable');
  assert.equal(keys.cancelled, 'mobile.market.paymentCancelled');
  assert.equal(keys.verify_failed, 'mobile.market.paymentVerifyFailed');
  assert.equal(keys.success, 'mobile.market.paymentSuccess');
  assert.equal(new Set(Object.values(keys)).size, 5);
});

test('formatStoreOfferPrice formats IRR and USD amounts matching selected store currency', () => {
  assert.equal(formatStoreOfferPrice('USD', 500000, 1.99), '$1.99 USD');
  assert.ok(formatStoreOfferPrice('IRR', 500000, 1.99).includes('۵۰۰٬۰۰۰'));
});

test('pushTokenClient degrades gracefully without transport and forwards calls when wired', async () => {
  registerPushTokenTransport(null);
  assert.equal(hasPushTokenTransport(), false);
  assert.equal(await registerDevicePushToken('tok-1', 'android'), false);
  assert.equal(await unregisterDevicePushToken('tok-1'), false);

  const calls: Array<{ op: string; token: string; platform?: PushTokenPlatform }> = [];
  const transport: PushTokenTransport = {
    async register(token, platform) {
      calls.push({ op: 'register', token, platform });
      return true;
    },
    async unregister(token) {
      calls.push({ op: 'unregister', token });
      return true;
    }
  };

  registerPushTokenTransport(transport);
  assert.equal(hasPushTokenTransport(), true);

  // Blank tokens are ignored safely
  assert.equal(await registerDevicePushToken('   ', 'ios'), false);
  assert.equal(await unregisterDevicePushToken(''), false);
  assert.deepEqual(calls, []);

  assert.equal(await registerDevicePushToken('  fcm-token-42  ', 'android'), true);
  assert.equal(await unregisterDevicePushToken('  fcm-token-42  '), true);
  assert.deepEqual(calls, [
    { op: 'register', token: 'fcm-token-42', platform: 'android' },
    { op: 'unregister', token: 'fcm-token-42' }
  ]);

  // Transport errors are contained safely without throwing
  registerPushTokenTransport({
    async register() {
      throw new Error('network down');
    },
    async unregister() {
      throw new Error('network down');
    }
  });
  assert.equal(await registerDevicePushToken('tok-err', 'ios'), false);
  assert.equal(await unregisterDevicePushToken('tok-err'), false);

  // Clean up module state
  registerPushTokenTransport(null);
});
