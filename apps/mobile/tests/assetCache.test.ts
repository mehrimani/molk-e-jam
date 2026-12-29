import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AssetManifest } from '@molk/contracts';
import { HERO_ASSET_KEYS, TILE_ASSET_KEYS, TOKEN_ASSET_KEYS } from '@molk/assets';
import { TOKENS } from '@molk/game-data';
import {
  buildRemoteAssetUrl,
  resolveAssetFileName,
  resolveCachedAssetUri,
  resolveCosmeticAssetKey,
  resolveHeroAssetKey,
  sanitizeAssetFileName,
  type AssetCacheAdapter
} from '../src/platform/assetCacheCore.ts';

const SAMPLE_MANIFEST: AssetManifest = {
  version: '1.1.0',
  generatedAt: '2026-12-21T19:54:14.019Z',
  baseUrl: '/assets/pack',
  assets: [
    {
      key: 'hero_rostam',
      file: 'hero_rostam_v2.webp',
      sha256: 'abc',
      bytes: 1000,
      category: 'hero'
    },
    {
      key: 'board_center',
      file: 'board_center.webp',
      sha256: 'def',
      bytes: 2000,
      category: 'board'
    }
  ]
};

test('assetCacheCore sanitizes file names and builds normalized remote URLs', () => {
  assert.equal(sanitizeAssetFileName('hero_rostam.webp'), 'hero_rostam.webp');
  assert.equal(sanitizeAssetFileName('../secret.json'), null);
  assert.equal(sanitizeAssetFileName('sub/hero.webp'), null);
  assert.equal(sanitizeAssetFileName('hero\\rostam.webp'), null);
  assert.equal(sanitizeAssetFileName(''), null);

  assert.equal(
    buildRemoteAssetUrl('https://cdn.molk.ir/assets/pack///', '/hero_rostam.webp'),
    'https://cdn.molk.ir/assets/pack/hero_rostam.webp'
  );
  assert.equal(buildRemoteAssetUrl('https://cdn.molk.ir/assets/pack', '../bad.webp'), null);
  assert.equal(buildRemoteAssetUrl('', 'hero_rostam.webp'), null);
});

test('assetCacheCore resolves manifest filenames, hero keys, and cosmetic fallback keys', () => {
  assert.equal(resolveAssetFileName('hero_rostam', SAMPLE_MANIFEST), 'hero_rostam_v2.webp');
  assert.equal(resolveAssetFileName('tile_00_nowruz', SAMPLE_MANIFEST), 'tile_00_nowruz.webp');
  assert.equal(resolveAssetFileName('hero_zal', null), 'hero_zal.webp');
  assert.equal(resolveAssetFileName('../escape', SAMPLE_MANIFEST), null);
  assert.equal(resolveAssetFileName('', SAMPLE_MANIFEST), null);

  assert.equal(resolveHeroAssetKey({ id: 'rakhsh', heroAssetKey: 'hero_custom' }), 'hero_custom');
  assert.equal(resolveHeroAssetKey({ id: 'simurgh' }), 'hero_zal');
  assert.equal(resolveHeroAssetKey({ id: 'siavash' }), 'hero_siavash');
  assert.equal(resolveHeroAssetKey({ id: 'unknown_token' }), null);

  assert.equal(
    resolveCosmeticAssetKey({ previewKey: 'tile_39_persepolis', category: 'board_theme' }, SAMPLE_MANIFEST),
    'tile_39_persepolis'
  );
  assert.equal(
    resolveCosmeticAssetKey({ previewKey: 'board_center', category: 'dice_skin' }, SAMPLE_MANIFEST),
    'board_center'
  );
  assert.equal(
    resolveCosmeticAssetKey({ previewKey: 'dice_lapis_filigree', category: 'dice_skin' }, SAMPLE_MANIFEST),
    'card_back_chance'
  );
  assert.equal(
    resolveCosmeticAssetKey({ previewKey: 'theme_kiani_crown_gold', category: 'board_theme' }, SAMPLE_MANIFEST),
    'board_center'
  );
  assert.equal(
    resolveCosmeticAssetKey({ previewKey: 'frame_silver_shamseh', category: 'avatar_frame' }, SAMPLE_MANIFEST),
    'token_simurgh'
  );
});

test('resolveCachedAssetUri serves cache hits, downloads misses, and falls back gracefully', async () => {
  const downloaded: Array<{ remote: string; local: string }> = [];
  const existing = new Set<string>(['file:///cache/molk-assets/board_center.webp']);

  const cache: AssetCacheAdapter = {
    getLocalPath: (fileName) => `file:///cache/molk-assets/${fileName}`,
    exists: async (localPath) => existing.has(localPath),
    download: async (remoteUrl, localPath) => {
      downloaded.push({ remote: remoteUrl, local: localPath });
      existing.add(localPath);
      return localPath;
    }
  };

  // Cache hit — must not download
  const hit = await resolveCachedAssetUri({
    assetPackBaseUrl: 'https://cdn.molk.ir/assets/pack/',
    assetKey: 'board_center',
    manifest: SAMPLE_MANIFEST,
    cache
  });
  assert.deepEqual(hit, {
    uri: 'file:///cache/molk-assets/board_center.webp',
    source: 'cache',
    fileName: 'board_center.webp'
  });
  assert.equal(downloaded.length, 0);

  // Cache miss — downloads manifest filename
  const miss = await resolveCachedAssetUri({
    assetPackBaseUrl: 'https://cdn.molk.ir/assets/pack/',
    assetKey: 'hero_rostam',
    manifest: SAMPLE_MANIFEST,
    cache
  });
  assert.deepEqual(miss, {
    uri: 'file:///cache/molk-assets/hero_rostam_v2.webp',
    source: 'downloaded',
    fileName: 'hero_rostam_v2.webp'
  });
  assert.deepEqual(downloaded, [
    {
      remote: 'https://cdn.molk.ir/assets/pack/hero_rostam_v2.webp',
      local: 'file:///cache/molk-assets/hero_rostam_v2.webp'
    }
  ]);

  // Download failure — falls back to remote URL without throwing
  const failingCache: AssetCacheAdapter = {
    getLocalPath: (fileName) => `file:///cache/molk-assets/${fileName}`,
    exists: async () => false,
    download: async () => {
      throw new Error('offline');
    }
  };
  const fallback = await resolveCachedAssetUri({
    assetPackBaseUrl: 'https://cdn.molk.ir/assets/pack',
    assetKey: 'hero_zal',
    manifest: SAMPLE_MANIFEST,
    cache: failingCache
  });
  assert.deepEqual(fallback, {
    uri: 'https://cdn.molk.ir/assets/pack/hero_zal.webp',
    source: 'remote_fallback',
    fileName: 'hero_zal.webp'
  });

  // Invalid key — immediate missing fallback without hitting cache
  const invalid = await resolveCachedAssetUri({
    assetPackBaseUrl: 'https://cdn.molk.ir/assets/pack',
    assetKey: '../bad',
    manifest: SAMPLE_MANIFEST,
    cache: failingCache
  });
  assert.deepEqual(invalid, { uri: null, source: 'missing', fileName: null });

  // Missing base URL on cache miss — returns missing cleanly
  const noBase = await resolveCachedAssetUri({
    assetPackBaseUrl: '',
    assetKey: 'hero_arash',
    manifest: null,
    cache: failingCache
  });
  assert.deepEqual(noBase, { uri: null, source: 'missing', fileName: 'hero_arash.webp' });

  // Null local cache path — skips cache lookup/download and returns remote fallback
  const noLocalPathCache: AssetCacheAdapter = {
    getLocalPath: () => null,
    exists: async () => {
      throw new Error('should not check cache when localPath is null');
    },
    download: async () => {
      throw new Error('should not download when localPath is null');
    }
  };
  const remoteOnly = await resolveCachedAssetUri({
    assetPackBaseUrl: 'https://cdn.molk.ir/assets/pack',
    assetKey: 'hero_arash',
    manifest: null,
    cache: noLocalPathCache
  });
  assert.deepEqual(remoteOnly, {
    uri: 'https://cdn.molk.ir/assets/pack/hero_arash.webp',
    source: 'remote_fallback',
    fileName: 'hero_arash.webp'
  });
});

test('all 10 heroes, 10 tokens, 40 tiles, and board_center match the shipped Asset Pack manifest', () => {
  const manifestPath = path.resolve(import.meta.dirname, '../../../packages/assets/pack/manifest.json');
  const realManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as AssetManifest;
  const manifestKeys = new Set(realManifest.assets.map((entry) => entry.key));

  assert.equal(TOKENS.length, 10);
  for (const token of TOKENS) {
    const heroKey = resolveHeroAssetKey(token);
    assert.ok(heroKey && manifestKeys.has(heroKey), `Missing hero manifest key for ${token.id}`);
    const tokenKey = TOKEN_ASSET_KEYS[token.id];
    assert.ok(tokenKey && manifestKeys.has(tokenKey), `Missing token manifest key for ${token.id}`);
    assert.equal(heroKey, HERO_ASSET_KEYS[token.id]);
  }

  for (let tileId = 0; tileId < 40; tileId += 1) {
    const tileKey = TILE_ASSET_KEYS[tileId];
    assert.ok(tileKey && manifestKeys.has(tileKey), `Missing tile manifest key for tile ${tileId}`);
  }

  assert.ok(manifestKeys.has('board_center'));
  assert.ok(manifestKeys.has('card_back_chance'));
  assert.ok(manifestKeys.has('card_back_chest'));
});
