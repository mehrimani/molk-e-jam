import React from 'react';
import type { TreasuryItemDto } from '@molk/contracts';
import { t } from '@molk/i18n';

const RARITY_STYLES: Record<string, { color: string; bg: string }> = {
  common: { color: '#cbd5e1', bg: 'rgba(148,163,184,0.16)' },
  rare: { color: '#38bdf8', bg: 'rgba(56,189,248,0.16)' },
  epic: { color: '#c084fc', bg: 'rgba(192,132,252,0.18)' },
  legendary: { color: '#facc15', bg: 'rgba(250,204,21,0.18)' }
};

function getRarityMeta(rarity: string): { labelFa: string; color: string; bg: string } {
  switch (rarity) {
    case 'rare':
      return { labelFa: t('treasury.rarity.rare'), ...RARITY_STYLES.rare };
    case 'epic':
      return { labelFa: t('treasury.rarity.epic'), ...RARITY_STYLES.epic };
    case 'legendary':
      return { labelFa: t('treasury.rarity.legendary'), ...RARITY_STYLES.legendary };
    default:
      return { labelFa: t('treasury.rarity.common'), ...RARITY_STYLES.common };
  }
}

interface TreasuryItemCardProps {
  item: TreasuryItemDto;
  artUrl?: string;
  isBusy: boolean;
  onEquip: (item: TreasuryItemDto) => void;
}

export const TreasuryItemCard: React.FC<TreasuryItemCardProps> = ({
  item,
  artUrl,
  isBusy,
  onEquip
}) => {
  const rarity = getRarityMeta(item.rarity);
  const isEquippableSlot =
    item.category === 'board_theme' ||
    item.category === 'dice_skin' ||
    item.category === 'avatar_frame' ||
    item.category === 'relic_crest';
  const isActive = item.equipped || item.pinned;

  return (
    <div
      style={{
        padding: 12,
        borderRadius: 14,
        background: isActive ? 'var(--accent-glow-faint)' : 'rgba(255,255,255,0.03)',
        border: isActive
          ? `1.5px solid ${item.badgeColor}`
          : item.owned
            ? '1px solid rgba(244,200,91,0.24)'
            : '1px solid rgba(255,255,255,0.08)',
        opacity: item.owned ? 1 : 0.62,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 8
      }}
    >
      <div>
        <div className="flex-between" style={{ gap: 6, marginBottom: 8 }}>
          <span
            style={{
              fontSize: 9.5,
              fontWeight: 800,
              padding: '2px 7px',
              borderRadius: 999,
              background: rarity.bg,
              color: rarity.color
            }}
          >
            {rarity.labelFa} • {item.categoryFa}
          </span>
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: '50%',
              background: item.badgeColor,
              boxShadow: `0 0 8px ${item.badgeColor}`
            }}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            className="relic-slot"
            style={{
              width: 44,
              height: 44,
              flexShrink: 0,
              borderColor: item.badgeColor
            }}
          >
            {artUrl && <img src={artUrl} alt={item.nameFa} />}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#fff' }}>{item.nameFa}</div>
            <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2, lineHeight: 1.4 }}>
              {item.descriptionFa}
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
        {!item.owned ? (
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              padding: '4px 10px',
              borderRadius: 999,
              background: 'rgba(148,163,184,0.12)',
              color: '#94a3b8'
            }}
          >
            {t('treasury.status.locked')}
          </span>
        ) : isEquippableSlot ? (
          <button
            type="button"
            disabled={isBusy || (item.equipped && item.category !== 'relic_crest')}
            onClick={() => onEquip(item)}
            className={isActive ? 'btn-ghost-gold' : 'cta-luminous'}
            style={{
              padding: '5px 12px',
              borderRadius: 999,
              fontSize: 10.5,
              fontWeight: 800,
              opacity: isBusy ? 0.6 : 1
            }}
          >
            {item.category === 'relic_crest'
              ? item.pinned
                ? t('treasury.status.pinned')
                : t('treasury.actions.pin')
              : item.equipped
                ? t('treasury.status.equipped')
                : t('treasury.actions.equip')}
          </button>
        ) : (
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 800,
              padding: '4px 10px',
              borderRadius: 999,
              background: 'rgba(34,197,94,0.15)',
              color: '#86efac'
            }}
          >
            {t('treasury.status.unlocked')}
          </span>
        )}
      </div>
    </div>
  );
};
