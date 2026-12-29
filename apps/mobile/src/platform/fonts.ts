import * as Font from 'expo-font';
import { FONT_FAMILY } from '@/shared/theme/fonts';

const VAZIRMATN_FONT_ASSETS: Record<string, Font.FontSource> = {
  [FONT_FAMILY.regular]: require('../../assets/fonts/Vazirmatn-Regular.ttf'),
  [FONT_FAMILY.medium]: require('../../assets/fonts/Vazirmatn-Medium.ttf'),
  [FONT_FAMILY.semiBold]: require('../../assets/fonts/Vazirmatn-SemiBold.ttf'),
  [FONT_FAMILY.bold]: require('../../assets/fonts/Vazirmatn-Bold.ttf'),
  [FONT_FAMILY.extraBold]: require('../../assets/fonts/Vazirmatn-ExtraBold.ttf'),
  [FONT_FAMILY.black]: require('../../assets/fonts/Vazirmatn-Black.ttf')
};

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
