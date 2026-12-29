import React, { useEffect, useState } from 'react';
import type { HeroStatsResponseDto, HeroTelemetryStatsDto, PlayerProfile } from '@molk/contracts';
import { TOKENS } from '@molk/game-data';
import { t } from '@molk/i18n';
import { toFa, type ThemePalette } from '@molk/theme';
import { formatFaBalance } from '../../../shared/lib/persianFormat';
import {
  BoltSvg,
  CornerFiligreeSvg,
  SimurghCoin3DSvg,
  ToranjCrestSvg
} from '../../../shared/ui/TazhibSvgs';

interface HeroProfileCardProps {
  theme: ThemePalette;
  assetUrls: Record<string, string>;
  profile?: PlayerProfile | null;
  heroStats?: HeroStatsResponseDto | null;
  onSelectHeroKey?: (key: string) => void;
}

export const HeroProfileCard: React.FC<HeroProfileCardProps> = ({
  theme,
  assetUrls,
  profile,
  heroStats,
  onSelectHeroKey
}) => {
  const defaultHeroTokenId = theme.id === 'atash' ? 'derafsh' : 'rakhsh';
  const [selectedHeroId, setSelectedHeroId] = useState<string>(defaultHeroTokenId);

  const heroEntries: HeroTelemetryStatsDto[] =
    heroStats?.heroes && heroStats.heroes.length > 0
      ? heroStats.heroes
      : TOKENS.map((t) => {
          const b = t.baseStats ?? { zoorBazoo: 75, takht: 75, kherad: 75, paydari: 75, farrah: 75 };
          const zero = { zoorBazoo: 0, takht: 0, kherad: 0, paydari: 0, farrah: 0 };
          return {
            heroId: t.id,
            heroSlug: t.heroId ?? t.id,
            heroName: t.heroName ?? t.name,
            heroTitle: t.heroTitle ?? t.myth,
            heroAssetKey: t.heroAssetKey ?? `hero_${t.id}`,
            isOwned: true,
            statsHiddenUntilPurchased: false,
            matchesPlayed: 0,
            recentSampleCount: 0,
            wins: 0,
            baseStats: b,
            telemetryBonus: zero,
            totalStats: b
          };
        });

  useEffect(() => {
    setSelectedHeroId(defaultHeroTokenId);
    const matched = heroEntries.find((h) => h.heroId === defaultHeroTokenId);
    if (matched) onSelectHeroKey?.(matched.heroAssetKey);
  }, [theme.id, defaultHeroTokenId]);

  const activeHero =
    heroEntries.find((h) => h.heroId === selectedHeroId) ?? heroEntries[0];

  const chooseHero = (heroId: string) => {
    setSelectedHeroId(heroId);
    const matched = heroEntries.find((h) => h.heroId === heroId);
    if (matched) onSelectHeroKey?.(matched.heroAssetKey);
  };

  const heroPowerScore =
    activeHero.totalStats.zoorBazoo +
    activeHero.totalStats.takht +
    activeHero.totalStats.kherad +
    activeHero.totalStats.paydari +
    activeHero.totalStats.farrah;

  const accountLevel = profile?.level ?? 1;
  const accountFarrahXp = profile?.farrahXp ?? 0;
  const xpIntoLevel = accountFarrahXp % 500;
  const xpToNextLevel = 500 - xpIntoLevel;
  const xpPercent = Math.min(100, Math.round((xpIntoLevel / 500) * 100));

  const statRows: Array<{ key: string; label: string; total: number; bonus: number; hi?: boolean }> = [
    { key: 'zoorBazoo', label: t('dashboard.heroCard.stats.zoorBazoo'), total: activeHero.totalStats.zoorBazoo, bonus: activeHero.telemetryBonus.zoorBazoo },
    { key: 'takht', label: t('dashboard.heroCard.stats.takht'), total: activeHero.totalStats.takht, bonus: activeHero.telemetryBonus.takht, hi: true },
    { key: 'kherad', label: t('dashboard.heroCard.stats.kherad'), total: activeHero.totalStats.kherad, bonus: activeHero.telemetryBonus.kherad },
    { key: 'paydari', label: t('dashboard.heroCard.stats.paydari'), total: activeHero.totalStats.paydari, bonus: activeHero.telemetryBonus.paydari },
    { key: 'farrah', label: t('dashboard.heroCard.stats.farrah'), total: activeHero.totalStats.farrah, bonus: activeHero.telemetryBonus.farrah }
  ];

  return (
    <div className="tazhib-card" data-testid="hero-telemetry-card" style={{ padding: 0, overflow: 'visible' }}>
      <ToranjCrestSvg />

      <div className="hero-portrait-wrap">
        {(assetUrls[activeHero.heroAssetKey] || assetUrls.hero_rostam) && (
          <img
            src={assetUrls[activeHero.heroAssetKey] || assetUrls.hero_rostam}
            alt={activeHero.heroName}
          />
        )}
        <div className="hero-scrim-bottom" />
        <div className="hero-scrim-side" />
        <CornerFiligreeSvg side="right" />
        <CornerFiligreeSvg side="left" />

        {/* Top Controls */}
        <div className="hero-top-controls">
          <div className="hero-badge-row" style={{ flexWrap: 'wrap', gap: 6 }}>
            <span className="hero-level-pill">{t('dashboard.heroCard.levelBadge', { level: toFa(accountLevel) })}</span>
            <div className="hero-switcher-group" style={{ flexWrap: 'wrap' }}>
              {heroEntries.slice(0, 6).map((h) => (
                <button
                  key={h.heroId}
                  type="button"
                  onClick={() => chooseHero(h.heroId)}
                  className={`hero-dot ${activeHero.heroId === h.heroId ? 'active' : ''}`}
                  title={
                    h.statsHiddenUntilPurchased
                      ? t('dashboard.heroCard.lockedHeroTooltip', { name: h.heroName })
                      : h.heroName
                  }
                >
                  {h.statsHiddenUntilPurchased ? '🔒 ' : ''}
                  {h.heroName.split(' ')[0]}
                </button>
              ))}
            </div>
          </div>

          <div className="hero-power-pill" title={t('dashboard.heroCard.powerScoreTooltip')}>
            <BoltSvg />
            <span>{formatFaBalance(heroPowerScore)}</span>
          </div>
        </div>

        {/* Hero Name & Title */}
        <div className="hero-name-overlay">
          <div style={{ fontSize: 11, fontWeight: 700, color: 'rgba(252,211,77,0.92)', marginBottom: 2 }}>
            {activeHero.heroTitle}
          </div>
          <div className="flex-between" style={{ alignItems: 'flex-end' }}>
            <h1 className="gold-text" style={{ margin: 0, fontSize: 30, fontWeight: 900, filter: 'drop-shadow(0 4px 16px rgba(0,0,0,0.9))' }}>
              {activeHero.heroName}
            </h1>
            <span className="muted-sm" style={{ color: '#cbd5e1' }}>
              {t('dashboard.heroCard.xpToNextLevel', {
                xp: formatFaBalance(xpToNextLevel),
                nextLevel: toFa(accountLevel + 1)
              })}
            </span>
          </div>
        </div>
      </div>

      {/* XP Bar & 5 Mythic Stats */}
      <div style={{ padding: '8px 20px 20px' }}>
        <div className="flex-between" style={{ fontSize: 11, color: '#cbd5e1', marginBottom: 6 }}>
          <span style={{ fontWeight: 700, color: '#fde68a' }}>
            {formatFaBalance(xpIntoLevel)} <span style={{ color: '#94a3b8', fontWeight: 400 }}>{t('dashboard.heroCard.xpCapLabel')}</span>
          </span>
          <span style={{ color: 'var(--accent-glow)', fontWeight: 700 }}>
            {t('dashboard.heroCard.percent', { percent: toFa(xpPercent) })}
          </span>
        </div>
        <div className="bar-track" style={{ height: 10, padding: 1, marginBottom: 12 }}>
          <div className="bar-fill-luminous" style={{ width: `${xpPercent}%` }} />
        </div>

        <div className="flex-between" style={{ fontSize: 10, color: '#94a3b8', marginBottom: 10 }}>
          <span>{t('dashboard.heroCard.telemetryCaption', { window: toFa(heroStats?.windowSize ?? 20) })}</span>
          {!activeHero.statsHiddenUntilPurchased && (
            <span style={{ color: '#fde68a', fontWeight: 700 }}>
              {t('dashboard.heroCard.matchesRecord', {
                matches: toFa(activeHero.matchesPlayed),
                wins: toFa(activeHero.wins)
              })}
            </span>
          )}
        </div>

        {activeHero.statsHiddenUntilPurchased && (
          <div
            data-testid="locked-hero-stats-notice"
            style={{
              marginBottom: 10,
              padding: '8px 12px',
              borderRadius: 10,
              background: 'rgba(245,158,11,0.1)',
              border: '1px solid rgba(251,191,36,0.35)',
              fontSize: 11,
              color: '#fde68a'
            }}
          >
            {t('dashboard.heroCard.lockedStatsNotice')}
          </div>
        )}

        <div className="hero-stats-grid" data-testid="hero-five-stats">
          {statRows.map((s, i) => (
            <div key={s.key} className={`hero-stat-cell ${s.hi ? 'highlight' : ''}`}>
              <div style={{ fontSize: 10, color: s.hi ? 'var(--accent-glow)' : '#94a3b8' }}>{s.label}</div>
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 900,
                  marginTop: 2,
                  color: s.hi ? '#fff' : i === 4 ? '#fcd34d' : '#fef3c7'
                }}
              >
                {toFa(s.total)}
              </div>
              {!activeHero.statsHiddenUntilPurchased && s.bonus > 0 && (
                <div style={{ fontSize: 9, color: '#6ee7b7', fontWeight: 700 }}>
                  +{toFa(s.bonus)}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 3D POP-OUT OVERLAPPING SIMURGH COIN */}
      <SimurghCoin3DSvg />
    </div>
  );
};
