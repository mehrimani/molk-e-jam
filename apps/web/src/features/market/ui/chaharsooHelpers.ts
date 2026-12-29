import type { PaymentProvider } from '@molk/contracts';
import { t } from '@molk/i18n';
import { toFa } from '@molk/theme';
import { formatFaBalance } from '../../../shared/lib/persianFormat';

export function getProviderLabel(provider: PaymentProvider): string {
  switch (provider) {
    case 'zarinpal':
      return t('market.providers.zarinpal');
    case 'cafebazaar':
      return t('market.providers.cafebazaar');
    case 'myket':
      return t('market.providers.myket');
    case 'google_play':
      return t('market.providers.google_play');
    case 'apple_storekit':
      return t('market.providers.apple_storekit');
  }
}

const RARITY_STYLES: Record<string, { color: string; bg: string }> = {
  common: { color: '#cbd5e1', bg: 'rgba(148,163,184,0.16)' },
  rare: { color: '#38bdf8', bg: 'rgba(56,189,248,0.16)' },
  epic: { color: '#c084fc', bg: 'rgba(192,132,252,0.18)' },
  legendary: { color: '#facc15', bg: 'rgba(250,204,21,0.18)' }
};

export function getRarityMeta(rarity: string): { labelFa: string; color: string; bg: string } {
  switch (rarity) {
    case 'rare':
      return { labelFa: t('market.rarity.rare'), ...RARITY_STYLES.rare };
    case 'epic':
      return { labelFa: t('market.rarity.epic'), ...RARITY_STYLES.epic };
    case 'legendary':
      return { labelFa: t('market.rarity.legendary'), ...RARITY_STYLES.legendary };
    default:
      return { labelFa: t('market.rarity.common'), ...RARITY_STYLES.common };
  }
}

export function formatIrr(amountIrr: number): string {
  const toman = Math.round(amountIrr / 10);
  return t('market.price.irr', {
    toman: formatFaBalance(toman),
    rial: formatFaBalance(amountIrr)
  });
}

export function formatUsd(amountUsd: number): string {
  return `$${amountUsd.toFixed(2)} USD`;
}

export function formatCountdownFa(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = String(Math.floor(clamped / 3600)).padStart(2, '0');
  const m = String(Math.floor((clamped % 3600) / 60)).padStart(2, '0');
  const s = String(clamped % 60).padStart(2, '0');
  return toFa(`${h}:${m}:${s}`);
}
