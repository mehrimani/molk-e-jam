import React from 'react';
import type { LeagueStatusDto, RankedQueueStatusDto } from '@molk/contracts';
import { t } from '@molk/i18n';
import { toFa } from '@molk/theme';
import { MiniCrestSvg, WingedCrestSvg } from '../../../shared/ui/TazhibSvgs';

interface LeagueAndQueueCardProps {
  league?: LeagueStatusDto | null;
  queueStatus?: RankedQueueStatusDto | null;
  queueBusy?: boolean;
  queueError?: string | null;
  matchedRoomCode?: string | null;
  onToggleRankedQueue?: () => void;
  quickMatchStatus?: RankedQueueStatusDto | null;
  onToggleQuickMatchQueue?: () => void;
}

export const LeagueAndQueueCard: React.FC<LeagueAndQueueCardProps> = ({
  league,
  queueStatus,
  queueBusy = false,
  queueError,
  matchedRoomCode,
  onToggleRankedQueue,
  quickMatchStatus,
  onToggleQuickMatchQueue
}) => {
  return (
    <div className="tazhib-card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 16 }}>
      <MiniCrestSvg />
      <div
        style={{
          width: 56,
          height: 56,
          flexShrink: 0,
          borderRadius: 16,
          border: '1px solid rgba(252,211,77,0.45)',
          background: 'linear-gradient(to bottom, rgba(245,158,11,0.2), rgba(0,0,0,0.5))',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 0 22px -4px var(--gold-soft)'
        }}
      >
        <WingedCrestSvg />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="flex-between" style={{ flexWrap: 'wrap', gap: 6 }}>
          <div>
            <div style={{ fontSize: 10, color: '#94a3b8' }}>
              {t('dashboard.league.headerMmr', { mmr: toFa(league?.mmr ?? 1000) })}
              {league?.rank ? ` • ${t('dashboard.league.rankSuffix', { rank: toFa(league.rank) })}` : ''}
            </div>
            <div className="gold-text" data-testid="league-tier-name" style={{ fontSize: 18, fontWeight: 900 }}>
              {league?.tierNameFa ?? t('dashboard.league.fallbackTierName')}
            </div>
          </div>
          <span
            data-testid="league-next-tier"
            style={{
              fontSize: 11,
              color: '#fde68a',
              background: 'rgba(245,158,11,0.1)',
              border: '1px solid rgba(251,191,36,0.28)',
              padding: '4px 10px',
              borderRadius: 999
            }}
          >
            {league
              ? league.nextTierNameFa
                ? t('dashboard.league.pointsToNext', {
                    points: toFa(league.pointsToNextTier),
                    nextTier: league.nextTierNameFa
                  })
                : t('dashboard.league.topTier')
              : t('dashboard.league.fallbackNextTier')}
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginTop: 10 }}>
          {[1, 2, 3, 4].map((seg) => {
            const div = league?.division ?? 2;
            const pct = league?.progressPercent ?? 0;
            if (seg < div) {
              return (
                <div
                  key={seg}
                  style={{
                    height: 6,
                    borderRadius: 999,
                    background: 'var(--accent-glow)',
                    boxShadow: '0 0 8px var(--accent-glow)'
                  }}
                />
              );
            }
            if (seg === div) {
              return (
                <div
                  key={seg}
                  style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.15)', overflow: 'hidden' }}
                >
                  <div style={{ height: '100%', width: `${Math.max(8, pct)}%`, background: '#fcd34d' }} />
                </div>
              );
            }
            return (
              <div
                key={seg}
                style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.1)' }}
              />
            );
          })}
        </div>
        <div className="flex-between" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 10, color: queueError ? '#fca5a5' : '#94a3b8' }}>
            {queueError
              ? queueError
              : league && league.queueBanRemainingSeconds > 0
              ? t('dashboard.league.queueBan', {
                  minutes: toFa(Math.ceil(league.queueBanRemainingSeconds / 60))
                })
              : matchedRoomCode
              ? t('dashboard.league.matchedRoom', { roomCode: matchedRoomCode })
              : queueStatus?.inQueue
              ? t('dashboard.league.inQueueStatus', {
                  size: toFa(queueStatus.queueSize),
                  range: toFa(queueStatus.currentMmrRange)
                })
              : t('dashboard.league.queueIdleHint')}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {onToggleQuickMatchQueue && (
              <button
                type="button"
                data-testid="quick-match-queue-btn"
                disabled={queueBusy}
                onClick={onToggleQuickMatchQueue}
                className={quickMatchStatus?.inQueue ? 'btn-crimson' : 'btn-outline-gold'}
                style={{
                  padding: '6px 14px',
                  borderRadius: 999,
                  fontSize: 11,
                  opacity: queueBusy ? 0.55 : 1
                }}
              >
                {quickMatchStatus?.inQueue
                  ? t('dashboard.league.cancelQuickMatch')
                  : t('dashboard.league.startQuickMatch')}
              </button>
            )}
            {onToggleRankedQueue && (
              <button
                type="button"
                data-testid="ranked-solo-queue-btn"
                disabled={queueBusy || Boolean(league && league.queueBanRemainingSeconds > 0)}
                onClick={onToggleRankedQueue}
                className={queueStatus?.inQueue ? 'btn-crimson' : 'cta-luminous'}
                style={{
                  padding: '6px 14px',
                  borderRadius: 999,
                  fontSize: 11,
                  opacity: queueBusy || (league && league.queueBanRemainingSeconds > 0) ? 0.55 : 1
                }}
              >
                {queueBusy
                  ? t('dashboard.league.connecting')
                  : queueStatus?.inQueue
                  ? t('dashboard.league.cancelRankedQueue')
                  : t('dashboard.league.startRankedQueue')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
