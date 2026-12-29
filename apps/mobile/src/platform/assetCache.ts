import * as FileSystem from 'expo-file-system';
import type { AssetManifest, AssetManifestEntry } from '@molk/contracts';

const CACHE_DIR = `${FileSystem.cacheDirectory ?? ''}molk-assets/`;
const MANIFEST_FILE = `${CACHE_DIR}manifest.json`;

async function ensureCacheDir(): Promise<void> {
  if (!FileSystem.cacheDirectory) return;
  const info = await FileSystem.getInfoAsync(CACHE_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(CACHE_DIR, { intermediates: true });
  }
}

export function getCachedAssetPath(fileName: string): string {
  return `${CACHE_DIR}${fileName}`;
}

export async function readCachedManifest(): Promise<AssetManifest | null> {
  try {
    const info = await FileSystem.getInfoAsync(MANIFEST_FILE);
    if (!info.exists) return null;
    const raw = await FileSystem.readAsStringAsync(MANIFEST_FILE);
    return JSON.parse(raw) as AssetManifest;
  } catch {
    return null;
  }
}

export async function resolveAssetUri(assetPackBaseUrl: string, entry: AssetManifestEntry): Promise<string> {
  const localPath = getCachedAssetPath(entry.file);
  try {
    const info = await FileSystem.getInfoAsync(localPath);
    if (info.exists) return localPath;
    await ensureCacheDir();
    const remoteUrl = `${assetPackBaseUrl.replace(/\/+$/, '')}/${entry.file}`;
    const result = await FileSystem.downloadAsync(remoteUrl, localPath);
    return result.uri;
  } catch {
    return `${assetPackBaseUrl.replace(/\/+$/, '')}/${entry.file}`;
  }
}

export async function syncAssetManifest(assetPackBaseUrl: string): Promise<AssetManifest | null> {
  try {
    await ensureCacheDir();
    const remoteUrl = `${assetPackBaseUrl.replace(/\/+$/, '')}/manifest.json`;
    const response = await fetch(remoteUrl);
    if (!response.ok) return await readCachedManifest();
    const manifest = (await response.json()) as AssetManifest;
    await FileSystem.writeAsStringAsync(MANIFEST_FILE, JSON.stringify(manifest));
    return manifest;
  } catch {
    return await readCachedManifest();
  }
}
