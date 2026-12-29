import * as FileSystem from 'expo-file-system/legacy';
import type { AssetManifest, AssetManifestEntry } from '@molk/contracts';
import {
  buildRemoteAssetUrl,
  resolveCachedAssetUri,
  sanitizeAssetFileName,
  type AssetCacheAdapter,
  type ResolvedAssetResult
} from './assetCacheCore';

const CACHE_DIR = `${FileSystem.cacheDirectory ?? ''}molk-assets/`;
const MANIFEST_FILE = `${CACHE_DIR}manifest.json`;

type ManifestListener = (manifest: AssetManifest | null) => void;

let inMemoryManifest: AssetManifest | null = null;
const manifestListeners = new Set<ManifestListener>();
const inFlightDownloads = new Map<string, Promise<string>>();

function notifyManifestListeners(manifest: AssetManifest | null): void {
  inMemoryManifest = manifest;
  for (const listener of manifestListeners) {
    listener(manifest);
  }
}

async function ensureCacheDir(): Promise<void> {
  if (!FileSystem.cacheDirectory) return;
  const info = await FileSystem.getInfoAsync(CACHE_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(CACHE_DIR, { intermediates: true });
  }
}

const expoCacheAdapter: AssetCacheAdapter = {
  getLocalPath: (fileName) => getCachedAssetPath(fileName),
  exists: async (localPath) => {
    if (!FileSystem.cacheDirectory) return false;
    const info = await FileSystem.getInfoAsync(localPath);
    return info.exists;
  },
  download: async (remoteUrl, localPath) => {
    const existingPromise = inFlightDownloads.get(localPath);
    if (existingPromise) return existingPromise;

    const downloadPromise = (async () => {
      try {
        await ensureCacheDir();
        const result = await FileSystem.downloadAsync(remoteUrl, localPath);
        if (result.status !== 200) {
          throw new Error(`HTTP ${result.status}`);
        }
        return result.uri;
      } finally {
        inFlightDownloads.delete(localPath);
      }
    })();

    inFlightDownloads.set(localPath, downloadPromise);
    return downloadPromise;
  }
};

export function getCachedAssetPath(fileName: string): string | null {
  const safe = sanitizeAssetFileName(fileName);
  if (!safe) return null;
  return `${CACHE_DIR}${safe}`;
}

export function getLoadedManifest(): AssetManifest | null {
  return inMemoryManifest;
}

export function subscribeManifest(listener: ManifestListener): () => void {
  manifestListeners.add(listener);
  return () => {
    manifestListeners.delete(listener);
  };
}

export async function readCachedManifest(): Promise<AssetManifest | null> {
  if (inMemoryManifest) return inMemoryManifest;
  try {
    if (!FileSystem.cacheDirectory) return null;
    const info = await FileSystem.getInfoAsync(MANIFEST_FILE);
    if (!info.exists) return null;
    const raw = await FileSystem.readAsStringAsync(MANIFEST_FILE);
    const parsed = JSON.parse(raw) as AssetManifest;
    notifyManifestListeners(parsed);
    return parsed;
  } catch {
    return null;
  }
}

export async function resolveAssetUri(
  assetPackBaseUrl: string,
  entry: AssetManifestEntry
): Promise<string> {
  const result = await resolveCachedAssetUri({
    assetPackBaseUrl,
    assetKey: entry.key,
    manifest: {
      version: 'entry',
      generatedAt: '',
      baseUrl: assetPackBaseUrl,
      assets: [entry]
    },
    cache: expoCacheAdapter
  });
  return result.uri ?? buildRemoteAssetUrl(assetPackBaseUrl, entry.file) ?? '';
}

export async function resolveAssetByKey(
  assetPackBaseUrl: string,
  assetKey: string,
  manifest?: AssetManifest | null
): Promise<ResolvedAssetResult> {
  const activeManifest = manifest ?? inMemoryManifest ?? (await readCachedManifest());
  return resolveCachedAssetUri({
    assetPackBaseUrl,
    assetKey,
    manifest: activeManifest,
    cache: expoCacheAdapter
  });
}

export async function syncAssetManifest(assetPackBaseUrl: string): Promise<AssetManifest | null> {
  const manifestUrl = buildRemoteAssetUrl(assetPackBaseUrl, 'manifest.json');
  if (!manifestUrl) return await readCachedManifest();

  try {
    await ensureCacheDir();
    const response = await fetch(manifestUrl);
    if (!response.ok) return await readCachedManifest();
    const manifest = (await response.json()) as AssetManifest;
    if (FileSystem.cacheDirectory) {
      await FileSystem.writeAsStringAsync(MANIFEST_FILE, JSON.stringify(manifest));
    }
    notifyManifestListeners(manifest);
    return manifest;
  } catch {
    return await readCachedManifest();
  }
}
