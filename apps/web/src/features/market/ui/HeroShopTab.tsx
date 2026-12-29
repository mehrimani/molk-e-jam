import React from 'react';
import type { MarketHeroOfferDto } from '@molk/contracts';
import { t } from '@molk/i18n';
import { formatIrr, formatUsd } from './chaharsooHelpers';

interface HeroShopTabProps {
  heroes: MarketHeroOfferDto[];
  assetUrls: Record<string, string>;
  isGuest: boolean;
  busySku: string | null;
  onRequestLinkAccount: () => void;
  onCheckout: (skuId: string, titleFa: string) => void;
}

export const HeroShopTab: React.FC<HeroShopTabProps> = ({
  heroes,
  assetUrls,
  isGuest,
  busySku,
  onRequestLinkAccount,
  onCheckout
}) => {
  if (heroes.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: 32, color: '#fde68a' }}>
        {t('market.heroes.allUnlocked')}
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 12 }}>
      {heroes.map((hero) => (
        <div
          key={hero.skuId}
          style={{
            padding: 14,
            borderRadius: 14,
            background: 'rgba(15,23,42,0.68)',
            border: '1px solid rgba(252,211,77,0.28)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8
          }}
        >
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {assetUrls[hero.heroAssetKey] && (
              <img
                src={assetUrls[hero.heroAssetKey]}
                alt={hero.heroName}
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 12,
                  objectFit: 'cover',
                  border: '1px solid rgba(252,211,77,0.4)'
                }}
              />
            )}
            <div>
              <div className="gold-text" style={{ fontSize: 15, fontWeight: 900 }}>
                {hero.heroName}
              </div>
              <div style={{ fontSize: 11, color: '#94a3b8' }}>{hero.heroTitle}</div>
              <span
                style={{
                  display: 'inline-block',
                  marginTop: 4,
                  fontSize: 10,
                  padding: '2px 8px',
                  borderRadius: 999,
                  background: 'rgba(245,158,11,0.16)',
                  color: '#fcd34d'
                }}
              >
                {t('market.heroes.directPurchaseBadge')}
              </span>
            </div>
          </div>

          <div style={{ fontSize: 11.5, color: '#cbd5e1', lineHeight: 1.5 }}>
            <strong style={{ color: '#5eead4' }}>
              {t('market.heroes.specialPower', { powerName: hero.powerName })}
            </strong>{' '}
            {hero.powerDesc}
          </div>

          <div
            style={{
              marginTop: 'auto',
              paddingTop: 8,
              borderTop: '1px solid rgba(255,255,255,0.08)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6
            }}
          >
            <div style={{ fontSize: 11.5, color: '#fef3c7', fontWeight: 800 }}>
              {formatIrr(hero.priceIrr)}
            </div>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>
              {t('market.heroes.usdPrice', { price: formatUsd(hero.priceUsd) })}
            </div>
            <button
              type="button"
              disabled={busySku !== null}
              onClick={() => (isGuest ? onRequestLinkAccount() : onCheckout(hero.skuId, hero.heroName))}
              className="cta-luminous"
              style={{ padding: '8px 12px', borderRadius: 10, fontSize: 12, fontWeight: 900 }}
            >
              {isGuest
                ? t('market.actions.linkAccountFirst')
                : busySku === hero.skuId
                  ? t('market.actions.verifyingGateway')
                  : t('market.heroes.unlockButton')}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};
