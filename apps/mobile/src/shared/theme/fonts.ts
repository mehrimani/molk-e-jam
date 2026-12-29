export const FONT_FAMILY = {
  regular: 'Vazirmatn-Regular',
  medium: 'Vazirmatn-Medium',
  semiBold: 'Vazirmatn-SemiBold',
  bold: 'Vazirmatn-Bold',
  extraBold: 'Vazirmatn-ExtraBold',
  black: 'Vazirmatn-Black'
} as const;

export type FontWeightToken = '400' | '500' | '600' | '700' | '800' | '900' | 'normal' | 'bold';

export type VazirmatnFontFamily = (typeof FONT_FAMILY)[keyof typeof FONT_FAMILY];

const WEIGHT_TO_FAMILY: Record<FontWeightToken, VazirmatnFontFamily> = {
  '400': FONT_FAMILY.regular,
  normal: FONT_FAMILY.regular,
  '500': FONT_FAMILY.medium,
  '600': FONT_FAMILY.semiBold,
  '700': FONT_FAMILY.bold,
  bold: FONT_FAMILY.bold,
  '800': FONT_FAMILY.extraBold,
  '900': FONT_FAMILY.black
};

export function resolveFontFamily(
  weight: FontWeightToken | undefined,
  fontsLoaded: boolean
): VazirmatnFontFamily | undefined {
  if (!fontsLoaded) return undefined;
  return WEIGHT_TO_FAMILY[weight ?? '400'] ?? FONT_FAMILY.regular;
}
