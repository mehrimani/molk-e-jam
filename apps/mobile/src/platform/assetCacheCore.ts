import type { AssetManifest, AssetManifestEntry, TreasuryCategory } from '@molk/contracts';
import { HERO_ASSET_KEYS } from '@molk/assets';

const SAFE_KEY_PATTERN = /^[a-z0-9_]+$/i;
const DIRECT_ASSET_PREFIXES = ['hero_', 'tile_', 'token_', 'board_', 'card_back_'] as const;

const COSMETIC_CATEGORY_FALLBACKS: Record<TreasuryCategory, string> = {
  board_theme: 'board_center',
  dice_skin: 'card_back_chance',
  avatar_frame: 'token_simurgh',
  hero_skin: 'hero_rostam',
  relic_crest: 'token_taj',
  rajaz_pack: 'card_back_chest'
};

export function normalizeAssetBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

export function sanitizeAssetFileName(fileName: string): string | null {
  const trimmed = fileName.trim();
  if (!trimmed || trimmed.includes('..') || trimmed.includes('/') || trimmed.includes('\\')) {
    return null;
  }
  return trimmed;
}

export function buildRemoteAssetUrl(baseUrl: string, fileName: string): string | null {
  const normalizedBase = normalizeAssetBaseUrl(baseUrl);
  const safeFile = sanitizeAssetFileName(fileName.replace(/^\/+/, ''));
  if (!normalizedBase || !safeFile) return null;
  return `${normalizedBase}/${safeFile}`;
}

export function resolveAssetEntry(
  manifest: AssetManifest | null,
  assetKey: string
): AssetManifestEntry | null {
  if (!manifest || !assetKey) return null;
  return manifest.assets.find((entry) => entry.key === assetKey) ?? null;
}

export function resolveAssetFileName(
  assetKey: string,
  manifest: AssetManifest | null
): string | null {
  const key = assetKey.trim();
  if (!key || !SAFE_KEY_PATTERN.test(key)) return null;

  const entry = resolveAssetEntry(manifest, key);
  if (entry) {
    return sanitizeAssetFileName(entry.file);
  }
  return sanitizeAssetFileName(`${key}.webp`);
}

export function resolveHeroAssetKey(hero: {
  id?: string | null;
  heroAssetKey?: string | null;
}): string | null {
  const explicit = hero.heroAssetKey?.trim();
  if (explicit && SAFE_KEY_PATTERN.test(explicit)) return explicit;
  if (!hero.id) return null;
  return HERO_ASSET_KEYS[hero.id] ?? null;
}

export function resolveCosmeticAssetKey(
  cosmetic: { previewKey?: string | null; category?: TreasuryCategory | string | null },
  manifest: AssetManifest | null
): string {
  const preview = cosmetic.previewKey?.trim() ?? '';
  if (preview && SAFE_KEY_PATTERN.test(preview)) {
    if (resolveAssetEntry(manifest, preview)) return preview;
    if (DIRECT_ASSET_PREFIXES.some((prefix) => preview.startsWith(prefix))) {
      return preview;
    }
  }
  if (cosmetic.category && cosmetic.category in COSMETIC_CATEGORY_FALLBACKS) {
    return COSMETIC_CATEGORY_FALLBACKS[cosmetic.category as TreasuryCategory];
  }
  return 'card_back_chest';
}

export interface AssetCacheAdapter {
  getLocalPath: (fileName: string) => string | null;
  exists: (localPath: string) => Promise<boolean>;
  download: (remoteUrl: string, localPath: string) => Promise<string>;
}

export type ResolvedAssetSource = 'cache' | 'downloaded' | 'remote_fallback' | 'missing';

export interface ResolvedAssetResult {
  uri: string | null;
  source: ResolvedAssetSource;
  fileName: string | null;
}

export interface ResolveCachedAssetParams {
  assetPackBaseUrl: string;
  assetKey: string;
  manifest: AssetManifest | null;
  cache: AssetCacheAdapter;
}

export async function resolveCachedAssetUri({
  assetPackBaseUrl,
  assetKey,
  manifest,
  cache
}: ResolveCachedAssetParams): Promise<ResolvedAssetResult> {
  const fileName = resolveAssetFileName(assetKey, manifest);
  if (!fileName) {
    return { uri: null, source: 'missing', fileName: null };
  }

  const localPath = cache.getLocalPath(fileName);
  if (localPath) {
    try {
      if (await cache.exists(localPath)) {
        return { uri: localPath, source: 'cache', fileName };
      }
    } catch {
      // Fall through to remote fetch if cache lookup fails.
    }
  }

  const remoteUrl = buildRemoteAssetUrl(assetPackBaseUrl, fileName);
  if (!remoteUrl) {
    return { uri: null, source: 'missing', fileName };
  }

  if (!localPath) {
    return { uri: remoteUrl, source: 'remote_fallback', fileName };
  }

  try {
    const downloadedUri = await cache.download(remoteUrl, localPath);
    return { uri: downloadedUri, source: 'downloaded', fileName };
  } catch {
    return { uri: remoteUrl, source: 'remote_fallback', fileName };
  }
}
