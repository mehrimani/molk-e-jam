export type ThemeId = 'lapis' | 'atash';

export interface ThemePalette {
  id: ThemeId;
  nameFa: string;
  subtitleFa: string;
  obsidian: string;
  lapisDeep: string;
  lapisPanel: string;
  lapisCard: string;
  cardBorder: string;
  cardBorderStrong: string;
  gold: string;
  goldBright: string;
  goldDeep: string;
  goldDim: string;
  accent: string;
  accentSoft: string;
  accentFaint: string;
  crimson: string;
  crimsonBright: string;
  parchment: string;
  parchmentDark: string;
  ink: string;
  textLight: string;
  textMuted: string;
  success: string;
  warning: string;
  scrimStrong: string;
  scrimSoft: string;
  ctaText: string;
  eventTitleFa: string;
  eventDescFa: string;
  eventTileKey: string;
  defaultHeroId: string;
}

export const THEMES: Record<ThemeId, ThemePalette> = {
  lapis: {
    id: 'lapis',
    nameFa: 'تالار لاجورد و فیروزه',
    subtitleFa: 'لاجورد شبانه، فیروزهٔ نیشابور و زرِ کیانی',
    obsidian: '#040814',
    lapisDeep: '#091226',
    lapisPanel: 'rgba(9, 18, 38, 0.84)',
    lapisCard: 'rgba(6, 12, 26, 0.92)',
    cardBorder: 'rgba(244, 200, 91, 0.28)',
    cardBorderStrong: 'rgba(27, 228, 212, 0.55)',
    gold: '#D4A843',
    goldBright: '#F4C85B',
    goldDeep: '#B88324',
    goldDim: 'rgba(244, 200, 91, 0.35)',
    accent: '#1BE4D4',
    accentSoft: 'rgba(27, 228, 212, 0.24)',
    accentFaint: 'rgba(27, 228, 212, 0.12)',
    crimson: '#B52D2D',
    crimsonBright: '#DC4C4C',
    parchment: '#F5ECDA',
    parchmentDark: '#E3D3B3',
    ink: '#1C140A',
    textLight: '#F6EFE2',
    textMuted: '#B4C1D4',
    success: '#34D399',
    warning: '#FBBF24',
    scrimStrong: 'rgba(4, 8, 20, 0.88)',
    scrimSoft: 'rgba(4, 8, 20, 0.52)',
    ctaText: '#06131C',
    eventTitleFa: 'شبِ دیوِ سپید و قلهٔ دماوند',
    eventDescFa: 'گشودنِ زنجیرهای البرز و نبرد برای تاجِ فَرّهِ ایزدی',
    eventTileKey: 'tile_37_damavand',
    defaultHeroId: 'rakhsh'
  },
  atash: {
    id: 'atash',
    nameFa: 'آتشکدهٔ فَرّه و عقیق',
    subtitleFa: 'ابسیدین، عقیقِ سرخِ آتشکده و طلای مذاب',
    obsidian: '#090406',
    lapisDeep: '#1A0A0E',
    lapisPanel: 'rgba(26, 10, 14, 0.86)',
    lapisCard: 'rgba(15, 6, 9, 0.94)',
    cardBorder: 'rgba(255, 196, 77, 0.32)',
    cardBorderStrong: 'rgba(255, 86, 56, 0.58)',
    gold: '#E69F2C',
    goldBright: '#FFC44D',
    goldDeep: '#B96E14',
    goldDim: 'rgba(255, 196, 77, 0.38)',
    accent: '#FF5638',
    accentSoft: 'rgba(255, 86, 56, 0.25)',
    accentFaint: 'rgba(255, 86, 56, 0.13)',
    crimson: '#B91C1C',
    crimsonBright: '#FF5638',
    parchment: '#F8EBDC',
    parchmentDark: '#E4CDB0',
    ink: '#1C0904',
    textLight: '#FDF2E9',
    textMuted: '#D6B9B2',
    success: '#34D399',
    warning: '#FFC44D',
    scrimStrong: 'rgba(15, 5, 8, 0.88)',
    scrimSoft: 'rgba(15, 5, 8, 0.52)',
    ctaText: '#1C0904',
    eventTitleFa: 'شبِ آتشکدهٔ آذرگشنسب',
    eventDescFa: 'شعلهٔ جاویدانِ کیانی برافروخته است؛ رَزم برای تاجِ خورشید',
    eventTileKey: 'tile_34_azargoshnasb',
    defaultHeroId: 'derafsh'
  }
};

export const COLORS = {
  obsidian: '#09111E',
  lapisDeep: '#0F1E33',
  lapisPanel: '#162B47',
  lapisCard: '#1D3658',
  gold: '#D4A843',
  goldBright: '#F3D27A',
  goldLight: '#F3D27A',
  goldDim: 'rgba(212, 168, 67, 0.35)',
  turquoise: '#1E9E9A',
  turquoiseSoft: 'rgba(30, 158, 154, 0.22)',
  crimson: '#B52D2D',
  crimsonBright: '#DC4C4C',
  parchment: '#F5ECDA',
  parchmentDark: '#E3D3B3',
  ink: '#1C140A',
  textLight: '#F4EFE4',
  textMuted: '#B4C1D4',
  success: '#34D399',
  warning: '#FBBF24'
} as const;

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toFa(value: string | number): string {
  return String(value).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);
}

export function getTheme(id: ThemeId): ThemePalette {
  return THEMES[id] ?? THEMES.lapis;
}
