import * as Font from 'expo-font';

/**
 * Bundled Vazirmatn font asset map.
 * To enable local Vazirmatn weights, place the `.ttf` files under `apps/mobile/assets/fonts/`:
 * - Vazirmatn-Regular.ttf
 * - Vazirmatn-Medium.ttf
 * - Vazirmatn-SemiBold.ttf
 * - Vazirmatn-Bold.ttf
 * - Vazirmatn-ExtraBold.ttf
 * - Vazirmatn-Black.ttf
 * and map them below with `require('../../assets/fonts/...')`.
 *
 * Kept empty while `.ttf` files are not committed so Metro bundling and startup never fail.
 */
const VAZIRMATN_FONT_ASSETS: Record<string, Font.FontSource> = {};

export function hasBundledAppFonts(): boolean {
  return Object.keys(VAZIRMATN_FONT_ASSETS).length > 0;
}

export async function loadAppFonts(): Promise<boolean> {
  if (!hasBundledAppFonts()) {
    return false;
  }
  try {
    await Font.loadAsync(VAZIRMATN_FONT_ASSETS);
    return true;
  } catch {
    return false;
  }
}
