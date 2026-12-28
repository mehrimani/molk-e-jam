import React, { useMemo, useState } from 'react';
import type { AchievementItemDto, AchievementsResponse } from '@molk/contracts';
import { toFa } from '@molk/theme';

interface AchievementsModalProps {
  visible: boolean;
  data: AchievementsResponse | null;
  assetUrls: Record<string, string>;
  onClose: () => void;
  onClaim: (achievementId: string) => Promise<void>;
  onPinChange: (achievementIds: string[]) => Promise<void>;
}

const CATEGORIES: Array<[string, string]> = [
  ['all', 'همه'],
  ['combat', 'رَزم و پیروزی'],
  ['haft_khan', 'هفت‌خوان و سپهر'],
  ['empire', 'سرزمین و آبادی'],
  ['wealth', 'گنج و خزانه'],
  ['heroes', 'پهلوانانِ شاهنامه'],
  ['endurance', 'پایداری در میدان'],
  ['mastery', 'استادیِ مُلکِ جَم']
];

export const AchievementsModal: React.FC<AchievementsModalProps> = ({
  visible,
  data,
  assetUrls,
  onClose,
  onClaim,
  onPinChange
}) => {
  const [category, setCategory] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const items = useMemo(() => {
    const list = data?.achievements ?? [];
    if (category === 'all') return list;
    return list.filter((a) => a.category === category);
  }, [data, category]);

  if (!visible) return null;

  const pinnedIds = data?.pinnedAchievementIds ?? [];

  const handleTogglePin = async (ach: AchievementItemDto) => {
    if (!ach.unlocked) return;
    setError(null);
    setBusyId(ach.id);
    try {
      const next = pinnedIds.includes(ach.id)
        ? pinnedIds.filter((id) => id !== ach.id)
        : pinnedIds.length < 3
          ? [...pinnedIds, ach.id]
          : null;

      if (!next) {
        setError('حداکثر ۳ نشانِ افتخار می‌توانید روی پروفایل سنجاق کنید.');
        return;
      }
      await onPinChange(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'خطا در سنجاق کردن نشان');
    } finally {
      setBusyId(null);
    }
  };

  const handleClaim = async (ach: AchievementItemDto) => {
    setError(null);
    setBusyId(ach.id);
    try {
      await onClaim(ach.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'خطا در دریافت جایزه');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="tazhib-card modal-panel"
        style={{ maxWidth: 760, width: '94%', maxHeight: '86vh', display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'right' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h3 className="gold-text" style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>
              نشان‌های افتخار ({toFa(data?.unlockedCount ?? 0)} از {toFa(data?.totalCount ?? 140)})
            </h3>
            <div className="muted-sm" style={{ marginTop: 4 }}>
              تا ۳ نشانِ بازشده را روی پروفایل خود سنجاق کنید ({toFa(pinnedIds.length)} از ۳ سنجاق‌شده)
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost-gold"
            style={{ padding: '7px 16px', borderRadius: 999, fontSize: 12 }}
          >
            بستن
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {CATEGORIES.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setCategory(key)}
              className={category === key ? 'cta-luminous' : 'btn-ghost-gold'}
              style={{ padding: '5px 12px', borderRadius: 999, fontSize: 11 }}
            >
              {label}
            </button>
          ))}
        </div>

        {error && (
          <div style={{ padding: '8px 12px', borderRadius: 10, background: 'rgba(239,68,68,0.16)', border: '1px solid rgba(248,113,113,0.45)', color: '#fecaca', fontSize: 12 }}>
            {error}
          </div>
        )}

        <div style={{ overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10, paddingLeft: 4 }}>
          {items.map((ach) => {
            const pct = Math.min(100, Math.round((ach.progress / Math.max(1, ach.target)) * 100));
            const isPinned = pinnedIds.includes(ach.id);
            const busy = busyId === ach.id;
            return (
              <div
                key={ach.id}
                style={{
                  padding: 12,
                  borderRadius: 14,
                  background: ach.unlocked ? 'rgba(251,191,36,0.08)' : 'rgba(255,255,255,0.03)',
                  border: isPinned
                    ? '1px solid rgba(52,211,153,0.7)'
                    : ach.unlocked
                      ? '1px solid rgba(252,211,77,0.45)'
                      : '1px solid rgba(255,255,255,0.08)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 8
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div className="relic-slot" style={{ width: 40, height: 40, flexShrink: 0, opacity: ach.unlocked ? 1 : 0.45 }}>
                    {assetUrls[ach.iconKey] && <img src={assetUrls[ach.iconKey]} alt={ach.titleFa} />}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: ach.unlocked ? '#fef3c7' : '#cbd5e1' }}>
                      {ach.titleFa}
                    </div>
                    <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>{ach.descriptionFa}</div>
                  </div>
                </div>

                <div>
                  <div className="flex-between" style={{ fontSize: 10, color: '#cbd5e1', marginBottom: 4 }}>
                    <span>
                      {toFa(ach.progress)} / {toFa(ach.target)}
                    </span>
                    <span style={{ color: '#fde68a' }}>
                      +{toFa(ach.rewardGold)} زر • +{toFa(ach.rewardGems)} گوهر • +{toFa(ach.rewardFarrahXp)} فَرّه
                    </span>
                  </div>
                  <div style={{ height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${pct}%`,
                        background: ach.unlocked ? '#34d399' : 'var(--accent-glow)'
                      }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                  {ach.unlocked && !ach.claimed && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleClaim(ach)}
                      className="cta-luminous"
                      style={{ padding: '5px 10px', borderRadius: 999, fontSize: 10 }}
                    >
                      دریافت جایزه
                    </button>
                  )}
                  {ach.unlocked && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleTogglePin(ach)}
                      className="btn-ghost-gold"
                      style={{ padding: '5px 10px', borderRadius: 999, fontSize: 10 }}
                    >
                      {isPinned ? 'حذف سنجاق ✓' : 'سنجاق'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
