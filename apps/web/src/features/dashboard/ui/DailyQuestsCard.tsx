import React, { useEffect, useState } from 'react';
import type { DailyQuestDto, DailyQuestsResponse } from '@molk/contracts';
import { t } from '@molk/i18n';
import { toFa } from '@molk/theme';
import { MiniCrestSvg } from '../../../shared/ui/TazhibSvgs';

interface DailyQuestsCardProps {
  dailyQuests?: DailyQuestsResponse | null;
  assetUrls: Record<string, string>;
  onClaimQuest?: (questId: string) => Promise<void>;
  onRerollQuest?: (questId: string) => Promise<void>;
  onEnterBoard: () => void;
}

export const DailyQuestsCard: React.FC<DailyQuestsCardProps> = ({
  dailyQuests,
  assetUrls,
  onClaimQuest,
  onRerollQuest,
  onEnterBoard
}) => {
  const [questResetSec, setQuestResetSec] = useState(dailyQuests?.secondsUntilReset ?? 9 * 3600);
  const [questBusyId, setQuestBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (dailyQuests?.secondsUntilReset != null) {
      setQuestResetSec(dailyQuests.secondsUntilReset);
    }
  }, [dailyQuests?.secondsUntilReset]);

  useEffect(() => {
    const id = setInterval(() => {
      setQuestResetSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const liveQuests: DailyQuestDto[] = dailyQuests?.quests ?? [];
  const completedCount = liveQuests.filter((q) => q.completed).length;
  const resetHours = Math.floor(questResetSec / 3600);
  const resetMinutes = Math.floor((questResetSec % 3600) / 60);
  const rerollsLeft = dailyQuests?.rerollsRemaining ?? 0;

  return (
    <div className="tazhib-card" style={{ padding: 20 }}>
      <MiniCrestSvg />
      <div className="flex-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 6 }}>
        <h2 className="gold-text" style={{ margin: 0, fontSize: 14, fontWeight: 900 }}>{t('dashboard.dailyQuests.title')}</h2>
        <span className="muted-sm">
          {t('dashboard.dailyQuests.summary', {
            completed: toFa(completedCount),
            total: toFa(liveQuests.length || 3),
            hours: toFa(resetHours),
            minutes: toFa(String(resetMinutes).padStart(2, '0'))
          })}
        </span>
      </div>
      <div className="quests-grid">
        {liveQuests.map((q) => {
          const pct = `${Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100))}%`;
          const rewardLabel = q.rewardGems > 0
            ? t('dashboard.dailyQuests.rewardGoldGems', { gold: toFa(q.rewardGold), gems: toFa(q.rewardGems) })
            : t('dashboard.dailyQuests.rewardGoldFarrah', { gold: toFa(q.rewardGold), farrah: toFa(q.rewardFarrahXp) });
          const canClaim = q.completed && !q.claimed && Boolean(onClaimQuest);
          const canReroll = !q.completed && !q.claimed && rerollsLeft > 0 && Boolean(onRerollQuest);
          const isBusy = questBusyId === q.id;

          return (
            <div
              key={q.id}
              data-testid={`daily-quest-${q.difficulty}`}
              onClick={canClaim ? undefined : onEnterBoard}
              className={`quest-card ${!q.completed ? 'active-quest' : ''}`}
            >
              {assetUrls[q.imageKey] && <img src={assetUrls[q.imageKey]} alt={q.titleFa} />}
              <div className="quest-scrim" />
              <div
                className="flex-between"
                style={{ position: 'absolute', top: 8, right: 8, left: 8, gap: 4 }}
              >
                <span
                  style={{
                    fontSize: 9,
                    fontWeight: 800,
                    padding: '2px 7px',
                    borderRadius: 999,
                    background: 'rgba(0,0,0,0.65)',
                    border: '1px solid rgba(252,211,77,0.4)',
                    color: '#fde68a'
                  }}
                >
                  {rewardLabel}
                </span>
                {q.claimed ? (
                  <span
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      background: '#34d399',
                      color: '#020617',
                      fontSize: 11,
                      fontWeight: 900,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    ✓
                  </span>
                ) : canClaim ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={async (e) => {
                      e.stopPropagation();
                      setQuestBusyId(q.id);
                      try {
                        await onClaimQuest?.(q.id);
                      } finally {
                        setQuestBusyId(null);
                      }
                    }}
                    className="cta-luminous"
                    style={{ fontSize: 9, fontWeight: 900, padding: '2px 8px', borderRadius: 999 }}
                  >
                    {t('dashboard.dailyQuests.claim')}
                  </button>
                ) : canReroll ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    title={t('dashboard.dailyQuests.rerollTitle')}
                    onClick={async (e) => {
                      e.stopPropagation();
                      setQuestBusyId(q.id);
                      try {
                        await onRerollQuest?.(q.id);
                      } finally {
                        setQuestBusyId(null);
                      }
                    }}
                    style={{
                      fontSize: 9,
                      fontWeight: 800,
                      padding: '2px 7px',
                      borderRadius: 999,
                      background: 'rgba(15,23,42,0.8)',
                      border: '1px solid rgba(252,211,77,0.45)',
                      color: '#fde68a',
                      cursor: 'pointer'
                    }}
                  >
                    {t('dashboard.dailyQuests.reroll')}
                  </button>
                ) : (
                  <span
                    style={{
                      fontSize: 9,
                      fontWeight: 900,
                      padding: '2px 6px',
                      borderRadius: 999,
                      background: 'var(--accent-glow)',
                      color: '#020617'
                    }}
                  >
                    {t('dashboard.dailyQuests.active')}
                  </span>
                )}
              </div>
              <div style={{ position: 'absolute', bottom: 10, right: 10, left: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#fff' }}>{q.titleFa}</div>
                <div style={{ fontSize: 10, color: '#cbd5e1', marginTop: 2 }}>
                  {toFa(q.progress)} / {toFa(q.target)}
                </div>
                <div style={{ height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.16)', marginTop: 6, overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: pct,
                      background: q.completed ? '#34d399' : 'var(--accent-glow)'
                    }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
