import React, { useEffect, useState } from 'react';
import type { ActiveLiveEventResponse } from '@molk/contracts';
import { t, td } from '@molk/i18n';
import { toFa, type ThemePalette } from '@molk/theme';
import { formatEventRemainingFa, formatFaBalance } from '../../../shared/lib/persianFormat';

interface LiveEventBannerProps {
  theme: ThemePalette;
  assetUrls: Record<string, string>;
  liveEvent?: ActiveLiveEventResponse | null;
  liveEventLaunching?: boolean;
  liveEventError?: string | null;
  onEnterBoard: () => void;
  onPlayLiveEvent?: (eventId: string) => void;
  onClaimEventMilestone?: (eventId: string, milestoneIndex: number) => Promise<void>;
}

export const LiveEventBanner: React.FC<LiveEventBannerProps> = ({
  theme,
  assetUrls,
  liveEvent,
  liveEventLaunching = false,
  liveEventError = null,
  onEnterBoard,
  onPlayLiveEvent,
  onClaimEventMilestone
}) => {
  const [eventElapsedSec, setEventElapsedSec] = useState(0);
  const [claimingMilestoneIdx, setClaimingMilestoneIdx] = useState<number | null>(null);

  useEffect(() => {
    setEventElapsedSec(0);
    const id = setInterval(() => {
      setEventElapsedSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [liveEvent?.serverNowUtc]);

  const activeEvent = liveEvent?.active ? liveEvent.event : null;
  const eventRemainingSec = activeEvent ? Math.max(0, activeEvent.remainingSeconds - eventElapsedSec) : 0;

  const eventImg =
    (activeEvent && assetUrls[activeEvent.bannerAssetKey]) ||
    assetUrls[theme.eventTileKey] ||
    assetUrls.tile_37_damavand;

  const evTitle = activeEvent ? activeEvent.titleFa : td(theme.eventTitleKey);
  const evDesc = activeEvent ? activeEvent.subtitleFa : td(theme.eventDescKey);
  const evPoints = activeEvent ? activeEvent.epicPoints : 1850;
  const evMaxPoints = activeEvent ? Math.max(1, activeEvent.maxPoints) : 3000;
  const evPct = Math.min(100, Math.round((evPoints / evMaxPoints) * 100));
  const evBadge = activeEvent
    ? t('dashboard.liveEvent.badgeActive', { remaining: formatEventRemainingFa(eventRemainingSec) })
    : t('dashboard.liveEvent.badgeFallback');

  return (
    <div
      data-testid="live-event-banner"
      className="tazhib-card"
      style={{ padding: 0, overflow: 'hidden', minHeight: 228, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
    >
      {eventImg && (
        <img
          src={eventImg}
          alt={evTitle}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: 'scale(1.04)' }}
        />
      )}
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.5) 55%, rgba(0,0,0,0.3) 100%)' }} />
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to left, rgba(0,0,0,0.72), transparent)' }} />

      <div className="flex-between" style={{ position: 'relative', zIndex: 2, padding: 16, gap: 8, flexWrap: 'wrap' }}>
        <span
          style={{
            padding: '4px 12px',
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 700,
            background: 'rgba(0,0,0,0.65)',
            border: '1px solid rgba(252,211,77,0.4)',
            color: '#fde68a',
            backdropFilter: 'blur(8px)'
          }}
        >
          {evBadge}
        </span>
        {activeEvent && (
          <span
            style={{
              padding: '3px 10px',
              borderRadius: 999,
              fontSize: 10,
              fontWeight: 700,
              background: 'rgba(255,86,56,0.22)',
              border: '1px solid rgba(255,86,56,0.5)',
              color: '#fecaca'
            }}
          >
            {activeEvent.modifier.duelStakeMultiplier > 1
              ? t('dashboard.liveEvent.duelMultiplier', { multiplier: toFa(activeEvent.modifier.duelStakeMultiplier) })
              : activeEvent.modifier.utilityRentMultiplier > 1
              ? t('dashboard.liveEvent.utilityMultiplier', { multiplier: toFa(activeEvent.modifier.utilityRentMultiplier) })
              : t('dashboard.liveEvent.specialRules')}
            {activeEvent.modifier.startingHaftKhan > 0
              ? ` • ${t('dashboard.liveEvent.startingChapterSuffix', { chapter: toFa(activeEvent.modifier.startingHaftKhan) })}`
              : ''}
          </span>
        )}
      </div>

      <div style={{ position: 'relative', zIndex: 2, padding: '12px 20px 18px' }}>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 900, color: '#fff', textShadow: '0 4px 18px rgba(0,0,0,0.95)' }}>
          {evTitle}
        </h2>
        <p style={{ margin: '4px 0 0', fontSize: 12, color: 'rgba(226,232,240,0.88)' }}>
          {evDesc}
        </p>

        {activeEvent && activeEvent.milestones.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {activeEvent.milestones.map((m) => {
              const busy = claimingMilestoneIdx === m.index;
              const currencyLabel =
                m.rewardCurrency === 'farrah_gems'
                  ? t('dashboard.liveEvent.currencyGems')
                  : t('dashboard.liveEvent.currencyGold');
              return (
                <div
                  key={m.index}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 10px',
                    borderRadius: 999,
                    fontSize: 10,
                    fontWeight: 700,
                    background: m.claimed
                      ? 'rgba(16,185,129,0.22)'
                      : m.unlocked
                      ? 'rgba(245,158,11,0.25)'
                      : 'rgba(15,23,42,0.72)',
                    border: m.claimed
                      ? '1px solid rgba(52,211,153,0.45)'
                      : m.unlocked
                      ? '1px solid rgba(252,211,77,0.65)'
                      : '1px solid rgba(255,255,255,0.16)',
                    color: m.claimed ? '#a7f3d0' : m.unlocked ? '#fef3c7' : '#cbd5e1'
                  }}
                >
                  <span>
                    {toFa(m.requiredPoints)} ← +{toFa(m.rewardAmount)} {currencyLabel}
                  </span>
                  {m.claimed ? (
                    <span style={{ color: '#34d399' }}>✓</span>
                  ) : m.unlocked && onClaimEventMilestone ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setClaimingMilestoneIdx(m.index);
                        try {
                          await onClaimEventMilestone(activeEvent.id, m.index);
                        } finally {
                          setClaimingMilestoneIdx(null);
                        }
                      }}
                      style={{
                        border: 'none',
                        borderRadius: 999,
                        padding: '2px 8px',
                        fontSize: 10,
                        fontWeight: 800,
                        cursor: 'pointer',
                        background: '#fcd34d',
                        color: '#020617'
                      }}
                    >
                      {busy ? '...' : t('dashboard.liveEvent.claim')}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        {liveEventError && (
          <div style={{ fontSize: 11, color: '#fda4af', marginTop: 8 }}>{liveEventError}</div>
        )}

        <div className="flex-between" style={{ marginTop: 14, gap: 16 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 11, color: '#fde68a', marginBottom: 4 }}>
              {t('dashboard.liveEvent.epicPointsProgress', {
                points: formatFaBalance(evPoints),
                maxPoints: formatFaBalance(evMaxPoints)
              })}
            </div>
            <div style={{ height: 8, borderRadius: 999, background: 'rgba(255,255,255,0.16)', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${evPct}%`,
                  borderRadius: 999,
                  background: 'linear-gradient(90deg, #ff5638, var(--gold))',
                  boxShadow: '0 0 12px #ff5638'
                }}
              />
            </div>
          </div>
          <button
            type="button"
            disabled={liveEventLaunching}
            onClick={() => {
              if (activeEvent && onPlayLiveEvent) {
                onPlayLiveEvent(activeEvent.id);
              } else {
                onEnterBoard();
              }
            }}
            className="cta-luminous"
            style={{
              padding: '10px 20px',
              borderRadius: 999,
              fontSize: 12,
              flexShrink: 0,
              opacity: liveEventLaunching ? 0.65 : 1
            }}
          >
            {liveEventLaunching ? t('dashboard.liveEvent.launching') : t('dashboard.liveEvent.enterBattle')}
          </button>
        </div>
      </div>
    </div>
  );
};
