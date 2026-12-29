import React, { useState } from 'react';
import type { SeasonOverviewDto, SeasonRewardDto, SeasonTrack } from '@molk/contracts';
import { t } from '@molk/i18n';
import { toFa } from '@molk/theme';
import { formatFaBalance } from '../../../shared/lib/persianFormat';

interface SeasonPassModalProps {
  visible: boolean;
  season: SeasonOverviewDto | null;
  farrahGems: number;
  assetUrls: Record<string, string>;
  onClose: () => void;
  onClaimTier: (tier: number, track: SeasonTrack) => Promise<void>;
  onUnlockRoyalPass: () => Promise<void>;
}

function formatRemainingDaysFa(remainingSeconds: number): string {
  const clamped = Math.max(0, Math.floor(remainingSeconds));
  const days = Math.floor(clamped / 86400);
  const hours = Math.floor((clamped % 86400) / 3600);
  if (days > 0) {
    return t('season.time.daysHoursRemaining', { days: toFa(days), hours: toFa(hours) });
  }
  return t('season.time.hoursRemaining', { hours: toFa(hours) });
}

function formatNumFa(val: number): string {
  return formatFaBalance(val);
}

function rewardIcon(reward: SeasonRewardDto): string {
  if (reward.type === 'farrah_gems') return '💎';
  if (reward.type === 'cosmetic') return '✨';
  return '🪙';
}

export const SeasonPassModal: React.FC<SeasonPassModalProps> = ({
  visible,
  season,
  farrahGems,
  assetUrls,
  onClose,
  onClaimTier,
  onUnlockRoyalPass
}) => {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!visible) return null;

  const handleClaim = async (tier: number, track: SeasonTrack) => {
    const key = `${tier}:${track}`;
    if (busyKey) return;
    setBusyKey(key);
    setError(null);
    try {
      await onClaimTier(tier, track);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('season.errors.claimFailed'));
    } finally {
      setBusyKey(null);
    }
  };

  const handleUnlock = async () => {
    if (unlockBusy) return;
    setUnlockBusy(true);
    setError(null);
    try {
      await onUnlockRoyalPass();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('season.errors.unlockFailed'));
    } finally {
      setUnlockBusy(false);
    }
  };

  const bannerUrl = season ? assetUrls[season.bannerAssetKey] || assetUrls.tile_27_simurgh : assetUrls.tile_27_simurgh;

  return (
    <div className="modal-backdrop" onClick={onClose} data-testid="season-pass-modal">
      <div
        className="tazhib-card modal-panel"
        style={{
          maxWidth: 780,
          width: '94vw',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          overflow: 'hidden',
          padding: 0
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Banner */}
        <div style={{ position: 'relative', padding: '18px 20px', overflow: 'hidden', flexShrink: 0 }}>
          {bannerUrl && (
            <img
              src={bannerUrl}
              alt={season?.fullNameFa ?? t('season.header.bannerAlt')}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.35 }}
            />
          )}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(to left, rgba(6,12,26,0.95), rgba(6,12,26,0.75))'
            }}
          />

          <div style={{ position: 'relative', zIndex: 2 }}>
            <div className="flex-between" style={{ gap: 12, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#fcd34d' }}>
                  {t('season.header.eyebrow', {
                    remaining: season ? formatRemainingDaysFa(season.remainingSeconds) : t('season.time.sixtyDays')
                  })}
                </div>
                <h2 className="gold-text" style={{ margin: '4px 0 0', fontSize: 22, fontWeight: 900 }}>
                  {season?.fullNameFa ?? t('season.header.defaultTitle')}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="btn-ghost-gold"
                style={{ padding: '6px 14px', borderRadius: 999, fontSize: 12 }}
              >
                {t('season.common.close')}
              </button>
            </div>

            {season && (
              <div style={{ marginTop: 12 }}>
                <div className="flex-between" style={{ fontSize: 12, color: '#fde68a', marginBottom: 6, flexWrap: 'wrap', gap: 8 }}>
                  <span style={{ fontWeight: 800 }}>
                    {t('season.progress.tier', {
                      current: toFa(season.currentTier),
                      total: toFa(season.totalTiers),
                      percent: toFa(season.progressPercent)
                    })}
                  </span>
                  <span style={{ color: '#cbd5e1' }}>
                    {t('season.progress.xpAndPeak', {
                      xp: formatNumFa(season.seasonXp),
                      maxXp: formatNumFa(season.maxSeasonXp),
                      peak: season.peakLeagueTierNameFa
                    })}
                  </span>
                </div>
                <div className="bar-track" style={{ height: 10, padding: 1 }}>
                  <div className="bar-fill-luminous" style={{ width: `${season.progressPercent}%` }} />
                </div>
              </div>
            )}

            {/* Royal Pass Banner */}
            {season && (
              <div
                className="flex-between"
                style={{
                  marginTop: 12,
                  padding: '10px 14px',
                  borderRadius: 14,
                  background: season.royalPassUnlocked
                    ? 'rgba(16,185,129,0.16)'
                    : 'linear-gradient(90deg, rgba(245,158,11,0.18), rgba(251,191,36,0.08))',
                  border: season.royalPassUnlocked
                    ? '1px solid rgba(52,211,153,0.45)'
                    : '1px solid rgba(252,211,77,0.45)',
                  gap: 12,
                  flexWrap: 'wrap'
                }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 900, color: season.royalPassUnlocked ? '#a7f3d0' : '#fef3c7' }}>
                    {season.royalPassUnlocked ? t('season.royalPass.activeTitle') : t('season.royalPass.inactiveTitle')}
                  </div>
                  <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2 }}>
                    {season.royalPassUnlocked
                      ? t('season.royalPass.activeDesc')
                      : t('season.royalPass.inactiveDesc')}
                  </div>
                </div>
                {!season.royalPassUnlocked && (
                  <button
                    type="button"
                    data-testid="unlock-royal-pass-btn"
                    disabled={unlockBusy}
                    onClick={handleUnlock}
                    className="cta-luminous"
                    style={{
                      padding: '8px 16px',
                      borderRadius: 999,
                      fontSize: 12,
                      fontWeight: 800,
                      opacity: unlockBusy ? 0.6 : 1
                    }}
                  >
                    {unlockBusy
                      ? t('season.royalPass.activating')
                      : t('season.royalPass.activateButton', {
                          cost: toFa(season.royalPassGemCost),
                          balance: toFa(farrahGems)
                        })}
                  </button>
                )}
              </div>
            )}

            {error && (
              <div style={{ marginTop: 8, fontSize: 12, color: '#fda4af', fontWeight: 700 }}>{error}</div>
            )}
          </div>
        </div>

        {/* Column Headers */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '92px 1fr 1fr',
            gap: 10,
            padding: '0 20px',
            fontSize: 11,
            fontWeight: 800,
            color: '#94a3b8',
            flexShrink: 0
          }}
        >
          <span>{t('season.columns.tier')}</span>
          <span style={{ color: '#e2e8f0' }}>{t('season.columns.freeTrack')}</span>
          <span style={{ color: '#fcd34d' }}>{t('season.columns.royalTrack')}</span>
        </div>

        {/* 50-Tier Scrollable List */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '0 20px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: 8
          }}
        >
          {season ? (
            season.tiers.map((tier) => (
              <div
                key={tier.tier}
                data-testid={`season-tier-row-${tier.tier}`}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '92px 1fr 1fr',
                  gap: 10,
                  alignItems: 'center',
                  padding: '10px 12px',
                  borderRadius: 14,
                  background: tier.unlocked ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.55)',
                  border: tier.unlocked
                    ? '1px solid rgba(252,211,77,0.3)'
                    : '1px solid rgba(255,255,255,0.08)'
                }}
              >
                {/* Tier Number */}
                <div>
                  <div style={{ fontSize: 14, fontWeight: 900, color: tier.unlocked ? '#fcd34d' : '#94a3b8' }}>
                    {t('season.tier.label', { tier: toFa(tier.tier) })}
                  </div>
                  <div style={{ fontSize: 10, color: '#64748b' }}>
                    {t('season.tier.requiredXp', { xp: formatNumFa(tier.requiredXp) })}
                  </div>
                </div>

                {/* Free Track */}
                <div
                  className="flex-between"
                  style={{
                    gap: 8,
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: tier.freeReward.claimed
                      ? 'rgba(16,185,129,0.14)'
                      : 'rgba(255,255,255,0.03)',
                    border: tier.freeReward.claimed
                      ? '1px solid rgba(52,211,153,0.35)'
                      : '1px solid rgba(255,255,255,0.08)'
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#e2e8f0' }}>
                    {rewardIcon(tier.freeReward)} {tier.freeReward.labelFa}
                  </span>
                  {tier.freeReward.claimed ? (
                    <span style={{ fontSize: 11, fontWeight: 800, color: '#34d399' }}>{t('season.status.claimed')}</span>
                  ) : tier.freeReward.canClaim ? (
                    <button
                      type="button"
                      data-testid={`claim-free-${tier.tier}`}
                      disabled={busyKey === `${tier.tier}:free`}
                      onClick={() => handleClaim(tier.tier, 'free')}
                      className="cta-luminous"
                      style={{ padding: '4px 12px', borderRadius: 999, fontSize: 11, fontWeight: 800 }}
                    >
                      {busyKey === `${tier.tier}:free` ? '...' : t('season.actions.claim')}
                    </button>
                  ) : (
                    <span style={{ fontSize: 10, color: '#64748b' }}>{t('season.status.locked')}</span>
                  )}
                </div>

                {/* Royal Track */}
                <div
                  className="flex-between"
                  style={{
                    gap: 8,
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: tier.royalReward.claimed
                      ? 'rgba(16,185,129,0.14)'
                      : season.royalPassUnlocked
                      ? 'rgba(245,158,11,0.12)'
                      : 'rgba(245,158,11,0.04)',
                    border: tier.royalReward.claimed
                      ? '1px solid rgba(52,211,153,0.35)'
                      : '1px solid rgba(252,211,77,0.22)'
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#fef3c7' }}>
                    {rewardIcon(tier.royalReward)} {tier.royalReward.labelFa}
                  </span>
                  {tier.royalReward.claimed ? (
                    <span style={{ fontSize: 11, fontWeight: 800, color: '#34d399' }}>{t('season.status.claimed')}</span>
                  ) : tier.royalReward.canClaim ? (
                    <button
                      type="button"
                      data-testid={`claim-royal-${tier.tier}`}
                      disabled={busyKey === `${tier.tier}:royal`}
                      onClick={() => handleClaim(tier.tier, 'royal')}
                      className="cta-luminous"
                      style={{ padding: '4px 12px', borderRadius: 999, fontSize: 11, fontWeight: 800 }}
                    >
                      {busyKey === `${tier.tier}:royal` ? '...' : t('season.actions.claim')}
                    </button>
                  ) : (
                    <span style={{ fontSize: 10, color: '#94a3b8' }}>
                      {season.royalPassUnlocked ? t('season.status.locked') : t('season.status.royalPassBadge')}
                    </span>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div style={{ textAlign: 'center', padding: 32, color: '#94a3b8', fontSize: 13 }}>
              {t('season.loading')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
