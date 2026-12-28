import type { AssetManifest } from '@molk/contracts';

export const TILE_ASSET_KEYS: Record<number, string> = {
  0: 'tile_00_nowruz',
  1: 'tile_01_hamoun',
  2: 'tile_event_chest',
  3: 'tile_03_samangan',
  4: 'tile_tax_divan',
  5: 'tile_05_balkh_chapar',
  6: 'tile_06_zabulistan',
  7: 'tile_event_chance',
  8: 'tile_08_kabulistan',
  9: 'tile_09_merv',
  10: 'tile_10_bizhan',
  11: 'tile_11_sepand',
  12: 'tile_12_anahita',
  13: 'tile_13_bahman',
  14: 'tile_14_dezh_sepid',
  15: 'tile_15_ctesiphon',
  16: 'tile_16_mazandaran',
  17: 'tile_event_chest',
  18: 'tile_18_hamavaran',
  19: 'tile_19_turan',
  20: 'tile_20_khan_rostam',
  21: 'tile_21_balkh_bami',
  22: 'tile_event_chance',
  23: 'tile_23_siavashgerd',
  24: 'tile_24_istakhr',
  25: 'tile_25_siraf',
  26: 'tile_26_ab_hayat',
  27: 'tile_27_simurgh',
  28: 'tile_28_mehr_fire',
  29: 'tile_29_tamisheh',
  30: 'tile_30_shaghad',
  31: 'tile_31_tus',
  32: 'tile_32_alborz',
  33: 'tile_event_chest',
  34: 'tile_34_azargoshnasb',
  35: 'tile_35_oxus',
  36: 'tile_event_chance',
  37: 'tile_37_damavand',
  38: 'tile_tax_sadeh',
  39: 'tile_39_persepolis'
};

export const TOKEN_ASSET_KEYS: Record<string, string> = {
  gorz: 'token_gorz',
  simurgh: 'token_simurgh',
  derafsh: 'token_derafsh',
  jam: 'token_jam',
  rakhsh: 'token_rakhsh',
  arash: 'token_arash',
  kaveh: 'token_kaveh',
  taj: 'token_taj',
  bazuband: 'token_bazuband',
  siavash: 'token_siavash'
};

export const HERO_ASSET_KEYS: Record<string, string> = {
  rakhsh: 'hero_rostam',
  simurgh: 'hero_zal',
  gorz: 'hero_fereydun',
  kaveh: 'hero_kaveh',
  jam: 'hero_kaykhosrow',
  arash: 'hero_arash',
  taj: 'hero_jamshid',
  derafsh: 'hero_gordafarid',
  bazuband: 'hero_tahmineh',
  siavash: 'hero_siavash'
};

export interface AssetPackProgress {
  loaded: number;
  total: number;
  percent: number;
  currentFile: string;
  offlineFallback: boolean;
}

/**
 * Downloads and caches the versioned Remote WebP Asset Pack on app launch (ADR-0003).
 * Uses Cache API on web (and can be backed by expo-file-system on native).
 */
export async function syncRemoteAssetPack(
  baseUrl: string,
  onProgress?: (progress: AssetPackProgress) => void
): Promise<{ manifest: AssetManifest | null; urls: Record<string, string>; offlineFallback: boolean }> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const urls: Record<string, string> = {};

  try {
    const res = await fetch(`${cleanBase}/manifest.json`, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const manifest = (await res.json()) as AssetManifest;
    const total = manifest.assets.length;
    const cacheApi = typeof caches !== 'undefined' ? await caches.open(`molk-assets-${manifest.version}`) : null;

    let loaded = 0;
    for (const item of manifest.assets) {
      const fullUrl = `${cleanBase}/${item.file}`;
      urls[item.key] = fullUrl;

      if (cacheApi) {
        const cached = await cacheApi.match(fullUrl);
        if (!cached) {
          const imgRes = await fetch(fullUrl);
          if (imgRes.ok) await cacheApi.put(fullUrl, imgRes.clone());
        }
      }
      loaded += 1;
      onProgress?.({
        loaded,
        total,
        percent: total > 0 ? Math.round((loaded / total) * 100) : 100,
        currentFile: item.file,
        offlineFallback: false
      });
    }

    return { manifest, urls, offlineFallback: false };
  } catch {
    onProgress?.({
      loaded: 0,
      total: 0,
      percent: 100,
      currentFile: 'حالت آفلاین (استفاده از طرح تذهیبی جایگزین)',
      offlineFallback: true
    });
    return { manifest: null, urls, offlineFallback: true };
  }
}
