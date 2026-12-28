import type { TreasuryOverviewDto, UpdateLoadoutRequest } from '@molk/contracts';
import type { ThemeId } from '@molk/theme';
import { authedFetch } from './authClient';

export async function fetchTreasury(): Promise<TreasuryOverviewDto> {
  const resp = await authedFetch('/api/treasury');
  if (!resp.ok) {
    throw new Error('خطا در دریافت اطلاعات گنجینه');
  }
  return (await resp.json()) as TreasuryOverviewDto;
}

export async function updateTreasuryLoadout(request: UpdateLoadoutRequest): Promise<TreasuryOverviewDto> {
  const resp = await authedFetch('/api/treasury/loadout', {
    method: 'PUT',
    body: JSON.stringify(request)
  });
  if (!resp.ok) {
    let message = 'خطا در ذخیرهٔ تجهیزات گنجینه';
    try {
      const err = (await resp.json()) as { error?: string };
      if (err.error) message = err.error;
    } catch {
      // ignore parse errors
    }
    throw new Error(message);
  }
  return (await resp.json()) as TreasuryOverviewDto;
}

export function resolveThemeVariant(equippedThemeId: string | undefined, treasury?: TreasuryOverviewDto | null): ThemeId {
  if (!equippedThemeId) return 'lapis';
  const item = treasury?.items.find((i) => i.id === equippedThemeId);
  if (item?.themeVariant === 'atash' || item?.themeVariant === 'lapis') {
    return item.themeVariant;
  }
  if (equippedThemeId === 'theme_atash' || equippedThemeId === 'theme_kiani_crown_gold' || equippedThemeId === 'theme_zabol_amber') {
    return 'atash';
  }
  return 'lapis';
}

export interface CosmeticBadgeDisplay {
  labelFa: string;
  color: string;
}

const KNOWN_DICE_BADGES: Record<string, CosmeticBadgeDisplay> = {
  dice_default_ivory: { labelFa: 'تاس عاج', color: '#e2e8f0' },
  dice_lapis_filigree: { labelFa: 'تاس لاجورد', color: '#38bdf8' },
  dice_saffron_caravan: { labelFa: 'تاس زعفرانی', color: '#f59e0b' },
  dice_simurgh_feather: { labelFa: 'تاس سیمرغ', color: '#2dd4bf' },
  dice_jam_e_jam: { labelFa: 'تاس جام جم', color: '#facc15' },
  dice_atash_ember: { labelFa: 'تاس اخگر', color: '#ef4444' },
  dice_farrah_celestial: { labelFa: 'تاس سپهر', color: '#a855f7' }
};

const KNOWN_FRAME_BADGES: Record<string, CosmeticBadgeDisplay> = {
  frame_default_gold: { labelFa: 'قاب زرین', color: '#f4c85b' },
  frame_bronze_toranj: { labelFa: 'قاب برنزی', color: '#d97706' },
  frame_silver_shamseh: { labelFa: 'قاب سیمین', color: '#cbd5e1' },
  frame_derafsh_kavian: { labelFa: 'قاب درفش', color: '#f43f5e' },
  frame_fire_ring: { labelFa: 'قاب آتش', color: '#ff5638' },
  frame_simurgh_wings: { labelFa: 'قاب سیمرغ', color: '#1be4d4' },
  frame_kiani_crown: { labelFa: 'قاب کیانی', color: '#facc15' }
};

export function getDiceBadgeDisplay(diceSkinId: string | undefined): CosmeticBadgeDisplay {
  if (!diceSkinId) return KNOWN_DICE_BADGES.dice_default_ivory;
  return KNOWN_DICE_BADGES[diceSkinId] ?? { labelFa: diceSkinId.replace(/^dice_/, '').replace(/_/g, ' '), color: '#38bdf8' };
}

export function getFrameBadgeDisplay(frameId: string | undefined): CosmeticBadgeDisplay {
  if (!frameId) return KNOWN_FRAME_BADGES.frame_default_gold;
  return KNOWN_FRAME_BADGES[frameId] ?? { labelFa: frameId.replace(/^frame_/, '').replace(/_/g, ' '), color: '#f4c85b' };
}
