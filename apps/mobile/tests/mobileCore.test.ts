import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ErrorCodes, PaymentProviders } from '@molk/contracts';
import { ApiClientError } from '@molk/api-client';
import {
  formatCountdownFa,
  formatFaBalance,
  formatFaNumber
} from '../src/shared/lib/persianFormat.ts';
import { mapErrorToMessage } from '../src/shared/lib/errorMapper.ts';
import {
  clampBoardZoom,
  computeFocusOffset,
  getTileGridCoord
} from '../src/features/board/lib/boardMath.ts';
import { filterRajazVerses, normalizePersianSearchText } from '../src/features/rajaz/lib/rajazSearch.ts';
import { getPaymentAdapter, getSupportedNativeProviders } from '../src/platform/payments/paymentRegistry.ts';
import { getStoreCurrencyForProvider } from '../src/platform/payments/storeAdapter.ts';

test('persianFormat converts digits, thousands separators, and countdowns to Persian', () => {
  assert.equal(formatFaNumber(42), '۴۲');
  assert.equal(formatFaBalance(12500), '۱۲٬۵۰۰');
  assert.equal(formatCountdownFa(125), '۰۲:۰۵');
  assert.equal(formatCountdownFa(3661), '۰۱:۰۱:۰۱');
  assert.equal(formatCountdownFa(-10), '۰۰:۰۰');
});

test('mapErrorToMessage maps server errorCode to localized i18n text without leaking raw server text', () => {
  const err = new ApiClientError({
    status: 403,
    errorCode: ErrorCodes.GuestAccountRequired,
    fallbackKey: 'errors.requestFailed',
    serverMessage: 'RAW_SERVER_SECRET'
  });
  const msg = mapErrorToMessage(err);
  assert.ok(!msg.includes('RAW_SERVER_SECRET'));
  assert.ok(msg.length > 0);
});

test('boardMath maps 40 perimeter tiles clockwise and clamps zoom safely', () => {
  assert.deepEqual(getTileGridCoord(0), { row: 10, col: 10 });
  assert.deepEqual(getTileGridCoord(10), { row: 10, col: 0 });
  assert.deepEqual(getTileGridCoord(20), { row: 0, col: 0 });
  assert.deepEqual(getTileGridCoord(30), { row: 0, col: 10 });

  assert.equal(clampBoardZoom(0.2), 1);
  assert.equal(clampBoardZoom(5), 2.6);
  assert.equal(clampBoardZoom(Number.NaN), 1);

  const offset = computeFocusOffset(0, 330, 2);
  assert.ok(offset.x < 0 && offset.y < 0);
});

test('rajazSearch normalizes Arabic letters, diacritics, and ZWNJ', () => {
  assert.equal(normalizePersianSearchText('كِتابِ‌ي'), 'کتاب ی');
  const matches = filterRajazVerses(
    [
      {
        id: 'v1',
        heroFa: 'رستم',
        situation: 'victory',
        situationFa: 'پیروزی',
        firstHemistich: 'چو رستم به پیکارِ دشمن شتافت',
        secondHemistich: 'فَرِ ایزدی بر سرِ او بتافت',
        fullText: 'چو رستم به پیکارِ دشمن شتافت',
        tags: []
      }
    ],
    'رستم پيكار'
  );
  assert.equal(matches.length, 1);
});

test('payment adapters return unavailable without native bridge and resolve currency accurately', async () => {
  const providers = getSupportedNativeProviders();
  assert.deepEqual(providers, [
    PaymentProviders.Cafebazaar,
    PaymentProviders.Myket,
    PaymentProviders.GooglePlay,
    PaymentProviders.AppleStorekit
  ]);

  const bazaar = getPaymentAdapter(PaymentProviders.Cafebazaar);
  assert.ok(bazaar);
  assert.equal(await bazaar.isAvailable(), false);
  const res = await bazaar.purchase({ skuId: 'hero_zal', checkoutToken: 't', currency: 'IRR', amount: 1000 });
  assert.equal(res.status, 'unavailable');

  assert.equal(getStoreCurrencyForProvider(PaymentProviders.Cafebazaar), 'IRR');
  assert.equal(getStoreCurrencyForProvider(PaymentProviders.Myket), 'IRR');
  assert.equal(getStoreCurrencyForProvider(PaymentProviders.GooglePlay), 'USD');
  assert.equal(getStoreCurrencyForProvider(PaymentProviders.AppleStorekit), 'USD');
});

test('mobile architecture guard: file sizes, no any/as never, no direct fetch or HubConnectionBuilder', () => {
  const srcDir = path.resolve(import.meta.dirname, '../src');
  const offenders: string[] = [];

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) {
        const rel = path.relative(srcDir, full).replace(/\\/g, '/');
        const content = fs.readFileSync(full, 'utf8');
        const lines = content.split(/\r?\n/);

        if (lines.length > 300) offenders.push(`LINE_CAP(${lines.length}): ${rel}`);
        if (/\bas\s+never\b/.test(content)) offenders.push(`AS_NEVER: ${rel}`);
        if (/:\s*any\b|\bas\s+any\b/.test(content)) offenders.push(`ANY_TYPE: ${rel}`);
        if (!rel.startsWith('platform/') && /\b(fetch\s*\(|HubConnectionBuilder)/.test(content)) {
          offenders.push(`DIRECT_NET: ${rel}`);
        }
      }
    }
  }

  walk(srcDir);
  assert.deepEqual(offenders, [], `Architecture guard violations:\n${offenders.join('\n')}`);
});
