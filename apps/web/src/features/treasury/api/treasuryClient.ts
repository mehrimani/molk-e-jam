import type { TreasuryOverviewDto, UpdateLoadoutRequest } from '@molk/contracts';
import type { ThemeId } from '@molk/theme';
import { t } from '@molk/i18n';
import { authedFetch } from '../../auth/api/authClient';

export async function fetchTreasury(): Promise<TreasuryOverviewDto> {
  const resp = await authedFetch('/api/treasury');
  if (!resp.ok) {
    throw new Error(t('treasury.errors.fetchFailed'));
  }
  return (await resp.json()) as TreasuryOverviewDto;
}

export async function updateTreasuryLoadout(request: UpdateLoadoutRequest): Promise<TreasuryOverviewDto> {
  const resp = await authedFetch('/api/treasury/loadout', {
    method: 'PUT',
    body: JSON.stringify(request)
  });
  if (!resp.ok) {
    let message = t('treasury.errors.saveLoadoutFailed');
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

const KNOWN_DICE_COLORS: Record<string, string> = {
  dice_default_ivory: '#e2e8f0',
  dice_lapis_filigree: '#38bdf8',
  dice_saffron_caravan: '#f59e0b',
  dice_simurgh_feather: '#2dd4bf',
  dice_jam_e_jam: '#facc15',
  dice_atash_ember: '#ef4444',
  dice_farrah_celestial: '#a855f7'
};

const KNOWN_FRAME_COLORS: Record<string, string> = {
  frame_default_gold: '#f4c85b',
  frame_bronze_toranj: '#d97706',
  frame_silver_shamseh: '#cbd5e1',
  frame_derafsh_kavian: '#f43f5e',
  frame_fire_ring: '#ff5638',
  frame_simurgh_wings: '#1be4d4',
  frame_kiani_crown: '#facc15'
};

function getDiceBadgeLabel(diceSkinId: string): string | undefined {
  switch (diceSkinId) {
    case 'dice_default_ivory':
      return t('treasury.diceBadges.dice_default_ivory');
    case 'dice_lapis_filigree':
      return t('treasury.diceBadges.dice_lapis_filigree');
    case 'dice_saffron_caravan':
      return t('treasury.diceBadges.dice_saffron_caravan');
    case 'dice_simurgh_feather':
      return t('treasury.diceBadges.dice_simurgh_feather');
    case 'dice_jam_e_jam':
      return t('treasury.diceBadges.dice_jam_e_jam');
    case 'dice_atash_ember':
      return t('treasury.diceBadges.dice_atash_ember');
    case 'dice_farrah_celestial':
      return t('treasury.diceBadges.dice_farrah_celestial');
    default:
      return undefined;
  }
}

function getFrameBadgeLabel(frameId: string): string | undefined {
  switch (frameId) {
    case 'frame_default_gold':
      return t('treasury.frameBadges.frame_default_gold');
    case 'frame_bronze_toranj':
      return t('treasury.frameBadges.frame_bronze_toranj');
    case 'frame_silver_shamseh':
      return t('treasury.frameBadges.frame_silver_shamseh');
    case 'frame_derafsh_kavian':
      return t('treasury.frameBadges.frame_derafsh_kavian');
    case 'frame_fire_ring':
      return t('treasury.frameBadges.frame_fire_ring');
    case 'frame_simurgh_wings':
      return t('treasury.frameBadges.frame_simurgh_wings');
    case 'frame_kiani_crown':
      return t('treasury.frameBadges.frame_kiani_crown');
    default:
      return undefined;
  }
}

export function getDiceBadgeDisplay(diceSkinId: string | undefined): CosmeticBadgeDisplay {
  const id = diceSkinId || 'dice_default_ivory';
  const label = getDiceBadgeLabel(id);
  if (label) return { labelFa: label, color: KNOWN_DICE_COLORS[id] };
  return { labelFa: id.replace(/^dice_/, '').replace(/_/g, ' '), color: '#38bdf8' };
}

export function getFrameBadgeDisplay(frameId: string | undefined): CosmeticBadgeDisplay {
  const id = frameId || 'frame_default_gold';
  const label = getFrameBadgeLabel(id);
  if (label) return { labelFa: label, color: KNOWN_FRAME_COLORS[id] };
  return { labelFa: id.replace(/^frame_/, '').replace(/_/g, ' '), color: '#f4c85b' };
}
