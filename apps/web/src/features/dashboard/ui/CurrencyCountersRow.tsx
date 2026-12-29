import React from 'react';
import type { SeasonOverviewDto, WalletSnapshot } from '@molk/contracts';
import { t } from '@molk/i18n';
import { toFa } from '@molk/theme';
import { formatFaBalance } from '../../../shared/lib/persianFormat';
import { MiniCoinSvg, MiniGemSvg } from '../../../shared/ui/TazhibSvgs';

interface CurrencyCountersRowProps {
  wallet?: WalletSnapshot | null;
  season?: SeasonOverviewDto | null;
  assetUrls: Record<string, string>;
  onOpenSeasonPass?: () => void;
}

export const CurrencyCountersRow: React.FC<CurrencyCountersRowProps> = ({
  wallet,
  season,
  assetUrls,
  onOpenSeasonPass
}) => {
  return (
    <div className="sub-row-12 sub-row-3-eq">
      {/* Treasury Gold Counter (زرِ خزانه) */}
      <div className="tazhib-card" style={{ padding: 16, overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div className="glow-aura" style={{ width: 96, height: 96, top: -24, left: -24, background: 'rgba(245,158,11,0.25)' }} />
        <div className="flex-between" style={{ position: 'relative', zIndex: 2 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(252,211,77,0.92)' }}>{t('dashboard.currencies.treasuryGold')}</span>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid rgba(252,211,77,0.6)',
              background: 'rgba(245,158,11,0.15)',
              boxShadow: '0 0 16px rgba(244,200,91,0.45)'
            }}
          >
            <MiniCoinSvg />
          </div>
        </div>
        <div
          data-testid="wallet-treasury-gold"
          className="gold-text"
          style={{ fontSize: 30, fontWeight: 900, marginTop: 8, position: 'relative', zIndex: 2 }}
        >
          {formatFaBalance(wallet?.treasuryGold ?? 0)}
        </div>
      </div>

      {/* Farrah Gems Counter (گوهرِ فَرّه) */}
      <div className="tazhib-card" style={{ padding: 16, overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div className="glow-aura" style={{ width: 96, height: 96, top: -24, left: -24, background: 'var(--accent-glow-soft)' }} />
        <div className="flex-between" style={{ position: 'relative', zIndex: 2 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-glow)' }}>{t('dashboard.currencies.farrahGems')}</span>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid var(--accent-glow-soft)',
              background: 'var(--accent-glow-faint)',
              boxShadow: '0 0 16px var(--accent-glow-soft)'
            }}
          >
            <MiniGemSvg />
          </div>
        </div>
        <div
          data-testid="wallet-farrah-gems"
          style={{ fontSize: 30, fontWeight: 900, color: '#fff', marginTop: 8, position: 'relative', zIndex: 2 }}
        >
          {formatFaBalance(wallet?.farrahGems ?? 0)}
        </div>
      </div>

      {/* Season Card (گذرنامهٔ فصلی) */}
      <div
        data-testid="season-pass-card"
        onClick={() => onOpenSeasonPass?.()}
        className="tazhib-card"
        style={{ padding: 0, overflow: 'hidden', minHeight: 112, cursor: onOpenSeasonPass ? 'pointer' : 'default' }}
      >
        {((season && assetUrls[season.bannerAssetKey]) || assetUrls.tile_27_simurgh) && (
          <img
            src={(season && assetUrls[season.bannerAssetKey]) || assetUrls.tile_27_simurgh}
            alt={season?.subtitleFa ?? t('dashboard.currencies.seasonBannerAlt')}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.55 }}
          />
        )}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(to left, var(--bg-base), rgba(6,12,26,0.7), transparent)'
          }}
        />
        <div style={{ position: 'relative', zIndex: 2, padding: 16, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div className="flex-between" style={{ alignItems: 'flex-start', gap: 6 }}>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#fcd34d' }}>
                {season?.titleFa ?? t('dashboard.currencies.seasonFallbackTitle')}
              </div>
              <div style={{ fontSize: 14, fontWeight: 900, color: '#fff', marginTop: 2 }}>
                {season?.subtitleFa ?? t('dashboard.currencies.seasonFallbackSubtitle')}
              </div>
            </div>
            {season?.royalPassUnlocked && (
              <span
                style={{
                  padding: '2px 7px',
                  borderRadius: 999,
                  fontSize: 9,
                  fontWeight: 800,
                  background: 'rgba(245,158,11,0.25)',
                  border: '1px solid rgba(252,211,77,0.55)',
                  color: '#fde68a'
                }}
              >
                {t('dashboard.currencies.royalPassBadge')}
              </span>
            )}
          </div>
          <div style={{ marginTop: 10 }}>
            <div className="flex-between" style={{ fontSize: 10, color: '#fde68a', marginBottom: 4 }}>
              <span data-testid="season-pass-tier">
                {t('dashboard.currencies.seasonTier', {
                  current: toFa(season?.currentTier ?? 0),
                  total: toFa(season?.totalTiers ?? 50)
                })}
              </span>
              <span data-testid="season-pass-percent">
                {t('dashboard.currencies.percent', { percent: toFa(season?.progressPercent ?? 0) })}
              </span>
            </div>
            <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.16)', overflow: 'hidden' }}>
              <div
                className="bar-fill-luminous"
                style={{ width: `${season?.progressPercent ?? 0}%`, boxShadow: 'none' }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
