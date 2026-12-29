import React from 'react';
import type { MarketDailyCosmeticDto } from '@molk/contracts';
import { t } from '@molk/i18n';
import { toFa } from '@molk/theme';
import { formatCountdownFa, getRarityMeta } from './chaharsooHelpers';

interface DailyShowcaseTabProps {
  offers: MarketDailyCosmeticDto[];
  remainingSeconds: number;
  busySku: string | null;
  onPurchase: (offer: MarketDailyCosmeticDto) => void;
}

export const DailyShowcaseTab: React.FC<DailyShowcaseTabProps> = ({
  offers,
  remainingSeconds,
  busySku,
  onPurchase
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
    <div className="flex-between" style={{ fontSize: 12, color: '#cbd5e1' }}>
      <span>{t('market.daily.subtitle')}</span>
      <span style={{ color: '#fde68a', fontWeight: 800 }}>
        {t('market.daily.resetsIn', { time: formatCountdownFa(remainingSeconds) })}
      </span>
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12 }}>
      {offers.map((item) => {
        const rarity = getRarityMeta(item.rarity);
        const currencyFa =
          item.currency === 'farrah_gems'
            ? t('market.currency.farrahGems')
            : t('market.currency.treasuryGold');
        return (
          <div
            key={item.cosmeticId}
            style={{
              padding: 14,
              borderRadius: 14,
              background: 'rgba(15,23,42,0.68)',
              border: `1px solid ${item.owned ? 'rgba(16,185,129,0.45)' : 'rgba(252,211,77,0.22)'}`,
              display: 'flex',
              flexDirection: 'column',
              gap: 8
            }}
          >
            <div className="flex-between">
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: 999,
                  color: rarity.color,
                  background: rarity.bg
                }}
              >
                {rarity.labelFa} • {item.categoryFa}
              </span>
              <span
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: '50%',
                  background: item.badgeColor
                }}
              />
            </div>
            <div style={{ fontSize: 14, fontWeight: 900, color: '#fef3c7' }}>{item.nameFa}</div>
            <div style={{ fontSize: 11.5, color: '#94a3b8', lineHeight: 1.5 }}>{item.descriptionFa}</div>
            <button
              type="button"
              disabled={item.owned || busySku !== null}
              onClick={() => onPurchase(item)}
              className={item.owned ? 'btn-ghost-gold' : 'cta-luminous'}
              style={{
                marginTop: 'auto',
                padding: '8px 12px',
                borderRadius: 10,
                fontSize: 12,
                fontWeight: 900,
                opacity: item.owned ? 0.6 : 1
              }}
            >
              {item.owned
                ? t('market.daily.owned')
                : busySku === item.cosmeticId
                  ? t('market.daily.purchasing')
                  : t('market.daily.buyFor', { price: toFa(item.price), currency: currencyFa })}
            </button>
          </div>
        );
      })}
    </div>
  </div>
);
