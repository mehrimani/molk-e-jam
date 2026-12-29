import React from 'react';
import type { MarketGemPackDto, MarketRoyalPassDto } from '@molk/contracts';
import { t } from '@molk/i18n';
import { toFa } from '@molk/theme';
import { formatIrr, formatUsd } from './chaharsooHelpers';

interface GemPacksTabProps {
  royalPass: MarketRoyalPassDto;
  gemPacks: MarketGemPackDto[];
  isGuest: boolean;
  busySku: string | null;
  onRequestLinkAccount: () => void;
  onCheckout: (skuId: string, titleFa: string) => void;
}

export const GemPacksTab: React.FC<GemPacksTabProps> = ({
  royalPass,
  gemPacks,
  isGuest,
  busySku,
  onRequestLinkAccount,
  onCheckout
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
    <div
      style={{
        padding: 16,
        borderRadius: 16,
        background: 'linear-gradient(135deg, rgba(250,204,21,0.16), rgba(15,23,42,0.85))',
        border: '1px solid rgba(250,204,21,0.5)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12
      }}
    >
      <div style={{ maxWidth: 520 }}>
        <div className="gold-text" style={{ fontSize: 17, fontWeight: 900 }}>
          👑 {royalPass.titleFa}
        </div>
        <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 4 }}>{royalPass.subtitleFa}</div>
        <div style={{ fontSize: 11.5, color: '#fde68a', marginTop: 6, fontWeight: 800 }}>
          {formatIrr(royalPass.priceIrr)} • {formatUsd(royalPass.priceUsd)}
        </div>
      </div>
      <button
        type="button"
        disabled={royalPass.owned || busySku !== null}
        onClick={() => (isGuest ? onRequestLinkAccount() : onCheckout(royalPass.skuId, royalPass.titleFa))}
        className={royalPass.owned ? 'btn-ghost-gold' : 'cta-luminous'}
        style={{ padding: '10px 18px', borderRadius: 999, fontSize: 12.5, fontWeight: 900 }}
      >
        {royalPass.owned
          ? t('market.royalPass.active')
          : isGuest
            ? t('market.actions.linkAccountFirst')
            : busySku === royalPass.skuId
              ? t('market.actions.verifying')
              : t('market.royalPass.activate')}
      </button>
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12 }}>
      {gemPacks.map((pack) => (
        <div
          key={pack.skuId}
          style={{
            padding: 14,
            borderRadius: 14,
            background: 'rgba(15,23,42,0.68)',
            border: '1px solid rgba(27,228,212,0.32)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8
          }}
        >
          <div className="flex-between">
            <span style={{ fontSize: 15, fontWeight: 900, color: '#5eead4' }}>
              {t('market.gems.amountLabel', { amount: toFa(pack.gemAmount) })}
            </span>
            {pack.bonusPercent > 0 && (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 900,
                  padding: '2px 7px',
                  borderRadius: 999,
                  background: 'rgba(16,185,129,0.2)',
                  color: '#6ee7b7'
                }}
              >
                {t('market.gems.bonusPercent', { percent: toFa(pack.bonusPercent) })}
              </span>
            )}
          </div>
          <div style={{ fontSize: 12, fontWeight: 800, color: '#fef3c7' }}>{pack.titleFa}</div>
          <div style={{ fontSize: 11, color: '#94a3b8' }}>{pack.subtitleFa}</div>
          <div style={{ marginTop: 'auto', paddingTop: 6, fontSize: 11.5, color: '#fde68a', fontWeight: 800 }}>
            {formatIrr(pack.priceIrr)}
          </div>
          <div style={{ fontSize: 11, color: '#94a3b8' }}>{formatUsd(pack.priceUsd)}</div>
          <button
            type="button"
            disabled={busySku !== null}
            onClick={() => (isGuest ? onRequestLinkAccount() : onCheckout(pack.skuId, pack.titleFa))}
            className="cta-luminous"
            style={{ padding: '8px 12px', borderRadius: 10, fontSize: 12, fontWeight: 900 }}
          >
            {isGuest
              ? t('market.gems.linkToBuy')
              : busySku === pack.skuId
                ? t('market.actions.verifying')
                : t('market.gems.buyPack')}
          </button>
        </div>
      ))}
    </div>
  </div>
);
