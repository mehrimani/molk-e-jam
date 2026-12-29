import React, { useEffect, useState } from 'react';
import type { CampaignOverview } from '@molk/contracts';
import { t } from '@molk/i18n';
import { toFa } from '@molk/theme';

interface HaftKhanCampaignCardProps {
  campaign?: CampaignOverview | null;
  campaignLaunching?: boolean;
  campaignError?: string | null;
  fallbackHaftKhan: number;
  assetUrls: Record<string, string>;
  onStartCampaignChapter?: (chapter: number) => void;
  onEnterBoard: () => void;
}

export const HaftKhanCampaignCard: React.FC<HaftKhanCampaignCardProps> = ({
  campaign,
  campaignLaunching = false,
  campaignError = null,
  fallbackHaftKhan,
  assetUrls,
  onStartCampaignChapter,
  onEnterBoard
}) => {
  const [selectedCampaignChapter, setSelectedCampaignChapter] = useState<number>(campaign?.currentChapter ?? 1);

  useEffect(() => {
    if (campaign?.currentChapter) {
      setSelectedCampaignChapter(campaign.currentChapter);
    }
  }, [campaign?.currentChapter]);

  const totalChapters = campaign?.totalChapters ?? 7;
  const currentChapter = campaign?.currentChapter ?? Math.max(1, fallbackHaftKhan);
  const completedCount = campaign?.completedCount ?? Math.max(0, currentChapter - 1);
  const activeNode = Math.min(totalChapters, Math.max(1, selectedCampaignChapter));
  const activeDef = campaign?.chapters.find((c) => c.chapter === activeNode);
  const heroArt = (activeDef && assetUrls[activeDef.tileAssetKey]) || assetUrls.board_center;
  const isLocked = activeDef ? activeDef.status === 'locked' : false;
  const progressPct = Math.min(100, Math.max(14, (currentChapter / totalChapters) * 100));

  return (
    <div className="tazhib-card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
      <div style={{ position: 'relative', height: 132, overflow: 'hidden' }}>
        {heroArt && (
          <img src={heroArt} alt={t('dashboard.campaign.title')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        )}
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, var(--bg-base), rgba(0,0,0,0.45), transparent)' }} />
        <div className="flex-between" style={{ position: 'absolute', top: 10, right: 12, left: 12 }}>
          <span
            style={{
              padding: '2px 10px',
              borderRadius: 999,
              fontSize: 10,
              fontWeight: 700,
              background: 'rgba(0,0,0,0.68)',
              border: '1px solid rgba(252,211,77,0.45)',
              color: '#fde68a'
            }}
          >
            {t('dashboard.campaign.title')}
          </span>
          <span
            style={{
              padding: '2px 8px',
              borderRadius: 999,
              fontSize: 10,
              fontWeight: 700,
              background: 'rgba(0,0,0,0.6)',
              color: 'var(--accent-glow)'
            }}
          >
            {t('dashboard.campaign.completedCount', {
              completed: toFa(completedCount),
              total: toFa(totalChapters)
            })}
          </span>
        </div>
        <div style={{ position: 'absolute', bottom: 8, right: 14, left: 14 }}>
          <div style={{ fontSize: 14, fontWeight: 900, color: '#fff' }}>
            {activeDef ? activeDef.title : t('dashboard.campaign.fallbackChapterTitle')}
          </div>
          {activeDef && (
            <div style={{ fontSize: 10, color: '#fde68a', marginTop: 2, opacity: 0.9 }}>
              {t('dashboard.campaign.chapterMeta', {
                subtitle: activeDef.subtitle,
                opponents: toFa(activeDef.opponentCount)
              })}
            </div>
          )}
        </div>
      </div>
      <div style={{ padding: '8px 16px 16px' }}>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '12px 0' }}>
          <div style={{ position: 'absolute', right: 8, left: 8, top: '50%', height: 2, background: 'rgba(255,255,255,0.16)', transform: 'translateY(-50%)' }} />
          <div
            style={{
              position: 'absolute',
              right: 8,
              width: `${progressPct}%`,
              top: '50%',
              height: 2,
              background: 'linear-gradient(270deg, var(--gold), var(--accent-glow))',
              transform: 'translateY(-50%)'
            }}
          />
          {[1, 2, 3, 4, 5, 6, 7].map((n) => {
            const ch = campaign?.chapters.find((c) => c.chapter === n);
            const done = ch ? ch.completed : n < currentChapter;
            const locked = ch ? ch.status === 'locked' : n > currentChapter;
            const selected = n === activeNode;
            return (
              <button
                key={n}
                type="button"
                disabled={locked}
                title={
                  ch
                    ? t('dashboard.campaign.nodeTooltip', {
                        title: ch.title,
                        status: locked
                          ? t('dashboard.campaign.statusLocked')
                          : done
                          ? t('dashboard.campaign.statusCompleted')
                          : t('dashboard.campaign.statusReady')
                      })
                    : t('dashboard.campaign.nodeFallbackTooltip', { chapter: toFa(n) })
                }
                onClick={() => !locked && setSelectedCampaignChapter(n)}
                style={{
                  position: 'relative',
                  zIndex: 2,
                  width: selected ? 26 : 21,
                  height: selected ? 26 : 21,
                  padding: 0,
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: selected ? 11 : 10,
                  fontWeight: 900,
                  cursor: locked ? 'not-allowed' : 'pointer',
                  opacity: locked ? 0.5 : 1,
                  background: selected ? '#fcd34d' : done ? 'var(--accent-glow)' : '#0f172a',
                  color: selected || done ? '#020617' : '#94a3b8',
                  border: selected || done ? 'none' : '1px solid rgba(255,255,255,0.25)',
                  boxShadow: selected
                    ? '0 0 0 4px rgba(251,191,36,0.25)'
                    : done
                    ? '0 0 10px var(--accent-glow)'
                    : 'none'
                }}
              >
                {done && !selected ? '✓' : toFa(n)}
              </button>
            );
          })}
        </div>

        {activeDef && (
          <div style={{ fontSize: 10, color: '#cbd5e1', marginBottom: 8, lineHeight: 1.5 }}>
            {activeDef.objectiveTitle}
          </div>
        )}

        {campaignError && (
          <div style={{ fontSize: 10, color: '#fca5a5', marginBottom: 8 }}>
            {campaignError}
          </div>
        )}

        <div className="flex-between" style={{ marginTop: 8, gap: 8 }}>
          <div>
            <div style={{ fontSize: 10, color: '#94a3b8' }}>
              {t('dashboard.campaign.chapterOf', { chapter: toFa(activeNode), total: toFa(totalChapters) })}
              {activeDef?.rewardClaimed ? ` • ${t('dashboard.campaign.rewardClaimed')}` : ''}
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#fef3c7' }}>
              {activeDef
                ? activeDef.rewardClaimed
                  ? t('dashboard.campaign.completedPractice')
                  : t('dashboard.campaign.rewardLabel', {
                      gold: toFa(activeDef.rewardTreasuryGold),
                      farrah: toFa(activeDef.rewardFarrahXp)
                    })
                : t('dashboard.campaign.continueOnBoard')}
            </div>
          </div>
          <button
            type="button"
            disabled={isLocked || campaignLaunching}
            onClick={() => {
              if (onStartCampaignChapter && campaign) {
                onStartCampaignChapter(activeNode);
              } else {
                onEnterBoard();
              }
            }}
            className="cta-luminous"
            style={{
              padding: '8px 14px',
              borderRadius: 999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              fontSize: 11,
              fontWeight: 800,
              opacity: isLocked || campaignLaunching ? 0.55 : 1
            }}
          >
            {campaignLaunching
              ? t('dashboard.campaign.launching')
              : activeDef?.completed
              ? t('dashboard.campaign.replayChapter')
              : t('dashboard.campaign.startChapter')}
          </button>
        </div>
      </div>
    </div>
  );
};
