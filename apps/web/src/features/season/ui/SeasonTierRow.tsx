import React from 'react';
import type { SeasonRewardDto, SeasonTierDto, SeasonTrack } from '@molk/contracts';
import { t } from '@molk/i18n';
import { toFa } from '@molk/theme';
import { formatFaBalance } from '../../../shared/lib/persianFormat';

function rewardIcon(reward: SeasonRewardDto): string {
  if (reward.type === 'farrah_gems') return '💎';
  if (reward.type === 'cosmetic') return '✨';
  return '🪙';
}

interface SeasonTierRowProps {
  tier: SeasonTierDto;
  royalPassUnlocked: boolean;
  busyKey: string | null;
  onClaim: (tier: number, track: SeasonTrack) => void;
}

export const SeasonTierRow: React.FC<SeasonTierRowProps> = ({
  tier,
  royalPassUnlocked,
  busyKey,
  onClaim
}) => (
  <div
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
    <div>
      <div style={{ fontSize: 14, fontWeight: 900, color: tier.unlocked ? '#fcd34d' : '#94a3b8' }}>
        {t('season.tier.label', { tier: toFa(tier.tier) })}
      </div>
      <div style={{ fontSize: 10, color: '#64748b' }}>
        {t('season.tier.requiredXp', { xp: formatFaBalance(tier.requiredXp) })}
      </div>
    </div>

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
          onClick={() => onClaim(tier.tier, 'free')}
          className="cta-luminous"
          style={{ padding: '4px 12px', borderRadius: 999, fontSize: 11, fontWeight: 800 }}
        >
          {busyKey === `${tier.tier}:free` ? '...' : t('season.actions.claim')}
        </button>
      ) : (
        <span style={{ fontSize: 10, color: '#64748b' }}>{t('season.status.locked')}</span>
      )}
    </div>

    <div
      className="flex-between"
      style={{
        gap: 8,
        padding: '8px 10px',
        borderRadius: 10,
        background: tier.royalReward.claimed
          ? 'rgba(16,185,129,0.14)'
          : royalPassUnlocked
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
          onClick={() => onClaim(tier.tier, 'royal')}
          className="cta-luminous"
          style={{ padding: '4px 12px', borderRadius: 999, fontSize: 11, fontWeight: 800 }}
        >
          {busyKey === `${tier.tier}:royal` ? '...' : t('season.actions.claim')}
        </button>
      ) : (
        <span style={{ fontSize: 10, color: '#94a3b8' }}>
          {royalPassUnlocked ? t('season.status.locked') : t('season.status.royalPassBadge')}
        </span>
      )}
    </div>
  </div>
);
