import React from 'react';
import type { AchievementsResponse, AchievementsSummaryDto } from '@molk/contracts';
import { t } from '@molk/i18n';
import { toFa } from '@molk/theme';

interface AchievementsRibbonProps {
  achievements?: AchievementsResponse | null;
  achievementsSummary?: AchievementsSummaryDto | null;
  assetUrls: Record<string, string>;
  onOpenAchievements?: () => void;
}

export const AchievementsRibbon: React.FC<AchievementsRibbonProps> = ({
  achievements,
  achievementsSummary,
  assetUrls,
  onOpenAchievements
}) => {
  const all = achievements?.achievements ?? achievementsSummary?.pinnedAchievements ?? [];
  const pinnedIds = achievements?.pinnedAchievementIds ?? achievementsSummary?.pinnedAchievementIds ?? [];
  const pinned = pinnedIds
    .map((id) => all.find((a) => a.id === id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));
  const displaySlots = pinned.length > 0
    ? pinned.slice(0, 3)
    : all.filter((a) => a.unlocked).slice(0, 3);
  const fallbackSlots = displaySlots.length > 0
    ? displaySlots.map((a) => ({ key: a.id, imgKey: a.iconKey, label: a.titleFa }))
    : [
        { key: 'slot1', imgKey: 'token_gorz', label: t('dashboard.achievements.fallbackDivkesh') },
        { key: 'slot2', imgKey: 'token_arash', label: t('dashboard.achievements.fallbackMarzafarin') },
        { key: 'slot3', imgKey: 'token_simurgh', label: t('dashboard.achievements.fallbackSimurghyar') }
      ];
  const remaining = Math.max(
    0,
    (achievements?.totalCount ?? achievementsSummary?.totalCount ?? 140) - fallbackSlots.length
  );

  return (
    <div className="tazhib-card flex-between" style={{ padding: '16px 20px', flexWrap: 'wrap', gap: 16 }}>
      <div>
        <div style={{ fontSize: 10, fontWeight: 700, color: 'rgba(252,211,77,0.85)' }}>{t('dashboard.achievements.title')}</div>
        <div data-testid="achievements-count" className="gold-text" style={{ fontSize: 24, fontWeight: 900, lineHeight: 1.2, marginTop: 2 }}>
          {toFa(achievements?.unlockedCount ?? achievementsSummary?.unlockedCount ?? 0)}{' '}
          <span style={{ fontSize: 12, WebkitTextFillColor: '#94a3b8', fontWeight: 400 }}>
            {t('dashboard.achievements.ofTotal', { total: toFa(achievements?.totalCount ?? achievementsSummary?.totalCount ?? 140) })}
          </span>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {fallbackSlots.map((slot) => (
          <div key={slot.key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <div className="relic-slot" style={{ width: 44, height: 44, opacity: displaySlots.length > 0 ? 1 : 0.45 }}>
              {assetUrls[slot.imgKey] && <img src={assetUrls[slot.imgKey]} alt={slot.label} />}
            </div>
            <span style={{ fontSize: 10, color: '#cbd5e1', maxWidth: 64, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {slot.label}
            </span>
          </div>
        ))}
        <button
          type="button"
          onClick={onOpenAchievements}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 4,
            background: 'transparent',
            border: 'none',
            padding: 0,
            cursor: 'pointer'
          }}
        >
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: '50%',
              border: '1px dashed rgba(252,211,77,0.45)',
              background: 'rgba(255,255,255,0.05)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
              fontWeight: 700,
              color: '#fde68a'
            }}
          >
            +{toFa(remaining)}
          </div>
          <span style={{ fontSize: 10, color: '#94a3b8' }}>{t('dashboard.achievements.viewAll')}</span>
        </button>
      </div>
    </div>
  );
};
