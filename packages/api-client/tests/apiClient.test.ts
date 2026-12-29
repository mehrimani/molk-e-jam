import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ErrorCodes } from '@molk/contracts';
import {
  ApiClientError,
  createInMemoryTokenStorage,
  createMolkApiClient,
  normalizeServerGameState
} from '../src/index.ts';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

test('api-client has zero browser or react-native dependencies', () => {
  const srcDir = path.resolve(import.meta.dirname, '../src');
  const forbidden = /\b(window|document|localStorage|react-native|expo-secure-store)\b/;
  const offenders: string[] = [];

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.ts')) {
        const content = fs.readFileSync(full, 'utf8');
        if (forbidden.test(content)) offenders.push(path.relative(srcDir, full));
      }
    }
  }

  walk(srcDir);
  assert.deepEqual(offenders, []);
});

test('apiJson parses errorCode and throws ApiClientError', async () => {
  const storage = createInMemoryTokenStorage();
  await storage.setTokens({
    accessToken: 'tok-valid',
    accessExpiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
    refreshToken: 'ref-valid'
  });

  const client = createMolkApiClient({
    baseUrl: 'https://api.molkejam.ir/',
    tokenStorage: storage,
    fetchImpl: async (url) => {
      assert.equal(url, 'https://api.molkejam.ir/api/market');
      return jsonResponse({ code: 'GUEST_ACCOUNT_REQUIRED', error: 'Link account first' }, 403);
    }
  });

  await assert.rejects(
    () => client.market.fetchMarket(),
    (err: unknown) => {
      assert.ok(err instanceof ApiClientError);
      assert.equal(err.status, 403);
      assert.equal(err.errorCode, ErrorCodes.GuestAccountRequired);
      assert.equal(err.fallbackKey, 'market.errors.fetchFailed');
      return true;
    }
  );
});

test('getValidAccessToken refreshes expired token once across concurrent calls', async () => {
  const storage = createInMemoryTokenStorage();
  await storage.setTokens({
    accessToken: 'expired',
    accessExpiresAtUtc: new Date(Date.now() - 10_000).toISOString(),
    refreshToken: 'ref-1'
  });

  let refreshCalls = 0;
  const client = createMolkApiClient({
    baseUrl: 'http://localhost:5000',
    tokenStorage: storage,
    fetchImpl: async (url) => {
      if (url.endsWith('/api/auth/refresh')) {
        refreshCalls += 1;
        return jsonResponse({
          userId: 'u1',
          authType: 'guest',
          isGuest: true,
          displayName: 'Rostam',
          startersLocked: false,
          accessToken: 'fresh-tok',
          accessExpiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
          refreshToken: 'ref-2',
          refreshExpiresAtUtc: new Date(Date.now() + 86400_000).toISOString()
        });
      }
      return jsonResponse({ ok: true });
    }
  });

  const [t1, t2] = await Promise.all([
    client.http.getValidAccessToken(),
    client.http.getValidAccessToken()
  ]);

  assert.equal(t1, 'fresh-tok');
  assert.equal(t2, 'fresh-tok');
  assert.equal(refreshCalls, 1);
});

test('normalizeServerGameState maps flat server fields to shared GameState shape', () => {
  const normalized = normalizeServerGameState({
    bankCaravanserais: 20,
    bankFortresses: 8,
    chanceDeck: [{ id: 'c1' }],
    chestDeck: [{ id: 'k1' }]
  });

  assert.deepEqual(normalized.bankSupply, { caravanserais: 20, fortresses: 8 });
  assert.equal(normalized.decks.chance.length, 1);
  assert.equal(normalized.decks.chest.length, 1);
  assert.equal(normalized.peekModal, null);
});

test('social push token endpoints match backend contract', async () => {
  const storage = createInMemoryTokenStorage();
  await storage.setTokens({
    accessToken: 'tok-valid',
    accessExpiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
    refreshToken: 'ref-valid'
  });

  const calls: Array<{ url: string; method?: string; body?: string }> = [];
  const client = createMolkApiClient({
    baseUrl: 'https://api.molkejam.ir',
    tokenStorage: storage,
    fetchImpl: async (url, init) => {
      calls.push({ url, method: init?.method, body: typeof init?.body === 'string' ? init.body : undefined });
      if (url.endsWith('/api/notifications/push-tokens')) {
        return jsonResponse({
          registered: true,
          token: 'ExponentPushToken[abc]',
          platform: 'android',
          active: true,
          updatedAtUtc: '2026-12-29T08:50:31Z'
        });
      }
      return new Response(null, { status: 204 });
    }
  });

  const registered = await client.social.registerPushToken('ExponentPushToken[abc]', 'android');
  assert.equal(registered.registered, true);
  assert.equal(registered.active, true);
  assert.equal(registered.platform, 'android');

  await client.social.unregisterPushToken('ExponentPushToken[abc]');

  assert.deepEqual(calls, [
    {
      url: 'https://api.molkejam.ir/api/notifications/push-tokens',
      method: 'POST',
      body: JSON.stringify({ token: 'ExponentPushToken[abc]', platform: 'android' })
    },
    {
      url: 'https://api.molkejam.ir/api/notifications/push-tokens/unregister',
      method: 'POST',
      body: JSON.stringify({ token: 'ExponentPushToken[abc]' })
    }
  ]);
});
