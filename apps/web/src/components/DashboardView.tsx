import React, { useEffect, useState } from 'react';
import type {
  AchievementsResponse,
  AchievementsSummaryDto,
  ActiveLiveEventResponse,
  CampaignOverview,
  ChestOverviewDto,
  DailyQuestDto,
  DailyQuestsResponse,
  GameState,
  HeroStatsResponseDto,
  HeroTelemetryStatsDto,
  LeaderboardEntryDto,
  LeagueStatusDto,
  OpenChestResponseDto,
  PlayerProfile,
  RankedQueueStatusDto,
  SeasonOverviewDto,
  TreasuryOverviewDto,
  TreasurySummaryDto,
  WalletSnapshot,
  WeeklyFarrahAnalyticsDto
} from '@molk/contracts';
import { TOKENS } from '@molk/game-data';
import { toFa, type ThemePalette } from '@molk/theme';
import {
  fetchChests,
  openFreeChest,
  openVictoryChest,
  speedupVictoryChest,
  startVictoryChest
} from '../services/chestClient';
import {
  BoltSvg,
  CornerFiligreeSvg,
  FarrahGem3DSvg,
  MiniCoinSvg,
  MiniCrestSvg,
  MiniGemSvg,
  SimurghCoin3DSvg,
  ToranjCrestSvg,
  WeeklyFarrahChartSvg,
  WingedCrestSvg
} from './TazhibSvgs';

interface DashboardViewProps {
  state: GameState;
  theme: ThemePalette;
  assetUrls: Record<string, string>;
  profile?: PlayerProfile | null;
  wallet?: WalletSnapshot | null;
  heroStats?: HeroStatsResponseDto | null;
  weeklyFarrah?: WeeklyFarrahAnalyticsDto | null;
  guestHeroNotice?: string | null;
  onDismissGuestHeroNotice?: () => void;
  dailyQuests?: DailyQuestsResponse | null;
  achievements?: AchievementsResponse | null;
  achievementsSummary?: AchievementsSummaryDto | null;
  onClaimQuest?: (questId: string) => Promise<void>;
  onRerollQuest?: (questId: string) => Promise<void>;
  onOpenAchievements?: () => void;
  chests?: ChestOverviewDto | null;
  onChestsUpdated?: (overview: ChestOverviewDto) => void;
  treasury?: TreasuryOverviewDto | null;
  treasurySummary?: TreasurySummaryDto | null;
  onOpenTreasury?: () => void;
  season?: SeasonOverviewDto | null;
  onOpenSeasonPass?: () => void;
  onWalletUpdated?: (wallet: WalletSnapshot) => void;
  league?: LeagueStatusDto | null;
  leaderboard?: LeaderboardEntryDto[];
  currentUserId?: string | null;
  queueStatus?: RankedQueueStatusDto | null;
  queueBusy?: boolean;
  queueError?: string | null;
  matchedRoomCode?: string | null;
  onToggleRankedQueue?: () => void;
  quickMatchStatus?: RankedQueueStatusDto | null;
  onToggleQuickMatchQueue?: () => void;
  campaign?: CampaignOverview | null;
  campaignLaunching?: boolean;
  campaignError?: string | null;
  liveEvent?: ActiveLiveEventResponse | null;
  liveEventLaunching?: boolean;
  liveEventError?: string | null;
  onEnterBoard: () => void;
  onStartCampaignChapter?: (chapter: number) => void;
  onPlayLiveEvent?: (eventId: string) => void;
  onClaimEventMilestone?: (eventId: string, milestoneIndex: number) => Promise<void>;
  onSelectHeroKey?: (key: string) => void;
}

function formatCountdownFa(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = String(Math.floor(clamped / 3600)).padStart(2, '0');
  const m = String(Math.floor((clamped % 3600) / 60)).padStart(2, '0');
  const s = String(clamped % 60).padStart(2, '0');
  return toFa(`${h}:${m}:${s}`);
}

function formatEventRemainingFa(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(clamped / 86400);
  const hours = Math.floor((clamped % 86400) / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  if (days > 0) {
    return `${toFa(days)} روز و ${toFa(hours)} ساعت باقی‌مانده`;
  }
  if (hours > 0) {
    return `${toFa(hours)} ساعت و ${toFa(mins)} دقیقه باقی‌مانده`;
  }
  return `${formatCountdownFa(clamped)} باقی‌مانده`;
}

function formatFaBalance(value: number): string {
  return toFa(value.toLocaleString('en-US')).replace(/,/g, '٬');
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  theme,
  assetUrls,
  profile,
  wallet,
  heroStats,
  weeklyFarrah,
  guestHeroNotice,
  onDismissGuestHeroNotice,
  dailyQuests,
  achievements,
  achievementsSummary,
  onClaimQuest,
  onRerollQuest,
  onOpenAchievements,
  chests,
  onChestsUpdated,
  treasury,
  treasurySummary,
  onOpenTreasury,
  season,
  onOpenSeasonPass,
  onWalletUpdated,
  league,
  leaderboard = [],
  currentUserId,
  queueStatus,
  queueBusy = false,
  queueError,
  matchedRoomCode,
  onToggleRankedQueue,
  quickMatchStatus,
  onToggleQuickMatchQueue,
  campaign,
  campaignLaunching = false,
  campaignError = null,
  liveEvent,
  liveEventLaunching = false,
  liveEventError = null,
  onEnterBoard,
  onStartCampaignChapter,
  onPlayLiveEvent,
  onClaimEventMilestone,
  onSelectHeroKey
}) => {
  const defaultHeroTokenId = theme.id === 'atash' ? 'derafsh' : 'rakhsh';
  const [selectedHeroId, setSelectedHeroId] = useState<string>(defaultHeroTokenId);
  const [questResetSec, setQuestResetSec] = useState(dailyQuests?.secondsUntilReset ?? 9 * 3600);
  const [questBusyId, setQuestBusyId] = useState<string | null>(null);
  const [elapsedSinceSync, setElapsedSinceSync] = useState(0);
  const [chestBusy, setChestBusy] = useState(false);
  const [chestError, setChestError] = useState<string | null>(null);
  const [lastChestReward, setLastChestReward] = useState<OpenChestResponseDto | null>(null);
  const [selectedCampaignChapter, setSelectedCampaignChapter] = useState<number>(campaign?.currentChapter ?? 1);
  const [eventElapsedSec, setEventElapsedSec] = useState(0);
  const [claimingMilestoneIdx, setClaimingMilestoneIdx] = useState<number | null>(null);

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
    if (dailyQuests?.secondsUntilReset != null) {
      setQuestResetSec(dailyQuests.secondsUntilReset);
    }
  }, [dailyQuests?.secondsUntilReset]);

  useEffect(() => {
    if (campaign?.currentChapter) {
      setSelectedCampaignChapter(campaign.currentChapter);
    }
  }, [campaign?.currentChapter]);

  useEffect(() => {
    setSelectedHeroId(defaultHeroTokenId);
    const matched = heroEntries.find((h) => h.heroId === defaultHeroTokenId);
    if (matched) onSelectHeroKey?.(matched.heroAssetKey);
  }, [theme.id, defaultHeroTokenId]);

  useEffect(() => {
    setElapsedSinceSync(0);
    const id = setInterval(() => {
      setElapsedSinceSync((s) => s + 1);
      setQuestResetSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [chests?.serverNowUtc]);

  useEffect(() => {
    setEventElapsedSec(0);
    const id = setInterval(() => {
      setEventElapsedSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [liveEvent?.serverNowUtc]);

  const activeEvent = liveEvent?.active ? liveEvent.event : null;
  const eventRemainingSec = activeEvent ? Math.max(0, activeEvent.remainingSeconds - eventElapsedSec) : 0;

  const activeUnlockingChest = chests?.victoryChests.find((c) => c.status === 'unlocking') ?? null;
  const activeReadyChest = chests?.victoryChests.find((c) => c.status === 'ready') ?? null;
  const freeRemaining = chests
    ? Math.max(0, chests.freeChest.remainingSeconds - elapsedSinceSync)
    : 3 * 3600 + 42 * 60 + 18;
  const activeChestRemaining = activeUnlockingChest
    ? Math.max(0, activeUnlockingChest.remainingSeconds - elapsedSinceSync)
    : 0;
  const primaryDisplaySec = activeUnlockingChest ? activeChestRemaining : freeRemaining;

  const handleOpenFreeChest = async () => {
    if (chestBusy) return;
    setChestBusy(true);
    setChestError(null);
    try {
      const res = await openFreeChest();
      setLastChestReward(res);
      onChestsUpdated?.(res.overview);
      onWalletUpdated?.(res.wallet);
    } catch (err) {
      setChestError(err instanceof Error ? err.message : 'خطا در گشودن صندوق');
    } finally {
      setChestBusy(false);
    }
  };

  const handleStartVictoryChest = async (chestId: string) => {
    if (chestBusy) return;
    setChestBusy(true);
    setChestError(null);
    try {
      await startVictoryChest(chestId);
      const refreshed = await fetchChests();
      onChestsUpdated?.(refreshed);
    } catch (err) {
      setChestError(err instanceof Error ? err.message : 'خطا در آغاز قفل‌گشایی');
    } finally {
      setChestBusy(false);
    }
  };

  const handleOpenVictoryChest = async (chestId: string) => {
    if (chestBusy) return;
    setChestBusy(true);
    setChestError(null);
    try {
      const res = await openVictoryChest(chestId);
      setLastChestReward(res);
      onChestsUpdated?.(res.overview);
      onWalletUpdated?.(res.wallet);
    } catch (err) {
      setChestError(err instanceof Error ? err.message : 'خطا در گشودن صندوق');
    } finally {
      setChestBusy(false);
    }
  };

  const handleSpeedupVictoryChest = async (chestId: string) => {
    if (chestBusy) return;
    setChestBusy(true);
    setChestError(null);
    try {
      const res = await speedupVictoryChest(chestId);
      onChestsUpdated?.(res.overview);
      onWalletUpdated?.(res.wallet);
    } catch (err) {
      setChestError(err instanceof Error ? err.message : 'خطا در تسریع صندوق');
    } finally {
      setChestBusy(false);
    }
  };

  const activeHero =
    heroEntries.find((h) => h.heroId === selectedHeroId) ?? heroEntries[0];

  const human = state.players.find((p) => !p.isAI) || state.players[0];
  const eventImg =
    (activeEvent && assetUrls[activeEvent.bannerAssetKey]) ||
    assetUrls[theme.eventTileKey] ||
    assetUrls.tile_37_damavand;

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
    { key: 'zoorBazoo', label: 'زور بازو', total: activeHero.totalStats.zoorBazoo, bonus: activeHero.telemetryBonus.zoorBazoo },
    { key: 'takht', label: 'تاخت', total: activeHero.totalStats.takht, bonus: activeHero.telemetryBonus.takht, hi: true },
    { key: 'kherad', label: 'خرد', total: activeHero.totalStats.kherad, bonus: activeHero.telemetryBonus.kherad },
    { key: 'paydari', label: 'پایداری', total: activeHero.totalStats.paydari, bonus: activeHero.telemetryBonus.paydari },
    { key: 'farrah', label: 'فَرّه', total: activeHero.totalStats.farrah, bonus: activeHero.telemetryBonus.farrah }
  ];

  return (
    <section className="dash-grid">
      {/* RIGHT COLUMN IN RTL (5fr): HERO CARD + DAILY KHANS + ACHIEVEMENTS */}
      <div className="stack-20">
        {guestHeroNotice && (
          <div
            data-testid="guest-hero-notice"
            className="tazhib-card"
            style={{
              padding: '12px 16px',
              background: 'rgba(245,158,11,0.12)',
              border: '1px solid rgba(251,191,36,0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12
            }}
          >
            <div style={{ fontSize: 12, color: '#fef3c7', lineHeight: 1.6 }}>
              <strong style={{ color: '#fcd34d' }}>اعلان پهلوان مهمان (اتاق ۶ نفره): </strong>
              {guestHeroNotice}
            </div>
            {onDismissGuestHeroNotice && (
              <button
                type="button"
                onClick={onDismissGuestHeroNotice}
                style={{
                  background: 'transparent',
                  border: '1px solid rgba(251,191,36,0.4)',
                  color: '#fde68a',
                  borderRadius: 8,
                  padding: '4px 8px',
                  fontSize: 11,
                  cursor: 'pointer',
                  flexShrink: 0
                }}
              >
                بستن
              </button>
            )}
          </div>
        )}

        {/* HERO BREAKOUT CARD */}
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
                <span className="hero-level-pill">رتبه {toFa(accountLevel)}</span>
                <div className="hero-switcher-group" style={{ flexWrap: 'wrap' }}>
                  {heroEntries.slice(0, 6).map((h) => (
                    <button
                      key={h.heroId}
                      type="button"
                      onClick={() => chooseHero(h.heroId)}
                      className={`hero-dot ${activeHero.heroId === h.heroId ? 'active' : ''}`}
                      title={h.statsHiddenUntilPurchased ? `${h.heroName} (قفل — آمار پس از خرید)` : h.heroName}
                    >
                      {h.statsHiddenUntilPurchased ? '🔒 ' : ''}
                      {h.heroName.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="hero-power-pill" title="مجموع ۵ ویژگی نمایشی (بدون اثر بر تاس و راهداری)">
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
                  {formatFaBalance(xpToNextLevel)} فَرّه تا رتبه {toFa(accountLevel + 1)}
                </span>
              </div>
            </div>
          </div>

          {/* XP Bar & 5 Mythic Stats */}
          <div style={{ padding: '8px 20px 20px' }}>
            <div className="flex-between" style={{ fontSize: 11, color: '#cbd5e1', marginBottom: 6 }}>
              <span style={{ fontWeight: 700, color: '#fde68a' }}>
                {formatFaBalance(xpIntoLevel)} <span style={{ color: '#94a3b8', fontWeight: 400 }}>/ ۵۰۰ فَرّه</span>
              </span>
              <span style={{ color: 'var(--accent-glow)', fontWeight: 700 }}>{toFa(xpPercent)}٪</span>
            </div>
            <div className="bar-track" style={{ height: 10, padding: 1, marginBottom: 12 }}>
              <div className="bar-fill-luminous" style={{ width: `${xpPercent}%` }} />
            </div>

            <div className="flex-between" style={{ fontSize: 10, color: '#94a3b8', marginBottom: 10 }}>
              <span>تله‌متری زندهٔ {toFa(heroStats?.windowSize ?? 20)} دست اخیر • بدون اثر بر تاس و راهداری</span>
              {!activeHero.statsHiddenUntilPurchased && (
                <span style={{ color: '#fde68a', fontWeight: 700 }}>
                  {toFa(activeHero.matchesPlayed)} دست ({toFa(activeHero.wins)} برد)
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
                🔒 این پهلوان هنوز خریداری نشده است؛ آمار عملکرد زندهٔ آن تا پیش از خریداری در چارسو محاسبه و نمایش داده نمی‌شود.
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

        {/* DAILY KHANS */}
        <div className="tazhib-card" style={{ padding: 20 }}>
          <MiniCrestSvg />
          {(() => {
            const liveQuests: DailyQuestDto[] = dailyQuests?.quests ?? [];
            const completedCount = liveQuests.filter((q) => q.completed).length;
            const resetHours = Math.floor(questResetSec / 3600);
            const resetMinutes = Math.floor((questResetSec % 3600) / 60);
            const rerollsLeft = dailyQuests?.rerollsRemaining ?? 0;

            return (
              <>
                <div className="flex-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 6 }}>
                  <h2 className="gold-text" style={{ margin: 0, fontSize: 14, fontWeight: 900 }}>خوان‌های روزانه</h2>
                  <span className="muted-sm">
                    {toFa(completedCount)} از {toFa(liveQuests.length || 3)} تکمیل • تجدید در {toFa(resetHours)}:{toFa(String(resetMinutes).padStart(2, '0'))}
                  </span>
                </div>
                <div className="quests-grid">
                  {liveQuests.map((q) => {
                    const pct = `${Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100))}%`;
                    const rewardLabel = q.rewardGems > 0
                      ? `+${toFa(q.rewardGold)} زر • +${toFa(q.rewardGems)} گوهر`
                      : `+${toFa(q.rewardGold)} زر • +${toFa(q.rewardFarrahXp)} فَرّه`;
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
                              دریافت
                            </button>
                          ) : canReroll ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              title="تعویض رایگانِ امروز"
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
                              ↻ تعویض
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
                              فعال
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
              </>
            );
          })()}
        </div>

        {/* ACHIEVEMENTS RIBBON */}
        <div className="tazhib-card flex-between" style={{ padding: '16px 20px', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: 'rgba(252,211,77,0.85)' }}>نشان‌های افتخار</div>
            <div data-testid="achievements-count" className="gold-text" style={{ fontSize: 24, fontWeight: 900, lineHeight: 1.2, marginTop: 2 }}>
              {toFa(achievements?.unlockedCount ?? achievementsSummary?.unlockedCount ?? 0)}{' '}
              <span style={{ fontSize: 12, WebkitTextFillColor: '#94a3b8', fontWeight: 400 }}>
                از {toFa(achievements?.totalCount ?? achievementsSummary?.totalCount ?? 140)}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {(() => {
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
                    { key: 'slot1', imgKey: 'token_gorz', label: 'دیوکش' },
                    { key: 'slot2', imgKey: 'token_arash', label: 'مرزآفرین' },
                    { key: 'slot3', imgKey: 'token_simurgh', label: 'سیمرغ‌یار' }
                  ];
              const remaining = Math.max(0, (achievements?.totalCount ?? achievementsSummary?.totalCount ?? 140) - fallbackSlots.length);

              return (
                <>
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
                    <span style={{ fontSize: 10, color: '#94a3b8' }}>همه</span>
                  </button>
                </>
              );
            })()}
          </div>
        </div>
      </div>

      {/* LEFT COLUMN IN RTL (7fr) */}
      <div className="stack-20">
        {/* TOP ROW: GOLD + FARRAH GEMS + SEASON */}
        <div className="sub-row-12 sub-row-3-eq">
          {/* Treasury Gold Counter (زرِ خزانه) */}
          <div className="tazhib-card" style={{ padding: 16, overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div className="glow-aura" style={{ width: 96, height: 96, top: -24, left: -24, background: 'rgba(245,158,11,0.25)' }} />
            <div className="flex-between" style={{ position: 'relative', zIndex: 2 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(252,211,77,0.92)' }}>زرِ خزانه</span>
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
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-glow)' }}>گوهرِ فَرّه</span>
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
                alt={season?.subtitleFa ?? 'سیمرغ'}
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
                    {season?.titleFa ?? 'فصل هفتم'}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 900, color: '#fff', marginTop: 2 }}>
                    {season?.subtitleFa ?? 'سیمرغ و اختران'}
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
                    👑 شاهی
                  </span>
                )}
              </div>
              <div style={{ marginTop: 10 }}>
                <div className="flex-between" style={{ fontSize: 10, color: '#fde68a', marginBottom: 4 }}>
                  <span data-testid="season-pass-tier">
                    پله {toFa(season?.currentTier ?? 0)} از {toFa(season?.totalTiers ?? 50)}
                  </span>
                  <span data-testid="season-pass-percent">
                    {toFa(season?.progressPercent ?? 0)}٪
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

        {/* SECOND ROW: SHAHANSHAH LEAGUE + ROYAL CHEST TIMER + 3D GEM */}
        <div className="sub-row-12 sub-row-league">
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
                    لیگِ شاهنشاهی • {toFa(league?.mmr ?? 1000)} امتیاز
                    {league?.rank ? ` • رتبه ${toFa(league.rank)}` : ''}
                  </div>
                  <div className="gold-text" data-testid="league-tier-name" style={{ fontSize: 18, fontWeight: 900 }}>
                    {league?.tierNameFa ?? 'مرزبانِ کیانی سوم'}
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
                      ? `${toFa(league.pointsToNextTier)} امتیاز تا ${league.nextTierNameFa}`
                      : 'اوجِ لیگِ شاهنشاهی'
                    : '۱۰۰ امتیاز تا مرزبانِ کیانی دوم'}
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
                    ? `محرومیت صف ترک بازی: ${toFa(Math.ceil(league.queueBanRemainingSeconds / 60))} دقیقه`
                    : matchedRoomCode
                    ? `دست ۴ نفرهٔ لیگ آماده شد (اتاق ${matchedRoomCode})`
                    : queueStatus?.inQueue
                    ? `در صف انفرادی لیگ (${toFa(queueStatus.queueSize)} پهلوان • بازه ±${toFa(queueStatus.currentMmrRange)})`
                    : 'ورود انفرادی ۴ نفره • پیشرفته • بدون بات'}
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
                      {quickMatchStatus?.inQueue ? 'لغو نبردِ سریع' : 'نبردِ سریع (۲-۴ نفره)'}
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
                        ? 'در حال اتصال...'
                        : queueStatus?.inQueue
                        ? 'لغو صف لیگ'
                        : 'صف لیگِ شاهنشاهی'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="tazhib-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10, overflow: 'visible' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div className="relic-slot" style={{ width: 52, height: 52, flexShrink: 0 }}>
                {assetUrls.token_jam && <img src={assetUrls.token_jam} alt="صندوقِ گنج‌نامه" />}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="flex-between" style={{ gap: 6 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'rgba(252,211,77,0.92)' }}>
                    {activeUnlockingChest
                      ? activeUnlockingChest.tierNameFa
                      : activeReadyChest
                      ? `${activeReadyChest.tierNameFa} آماده!`
                      : 'صندوقِ گنج‌نامه'}
                  </div>
                  {chests && (
                    <span style={{ fontSize: 10, color: '#94a3b8' }}>
                      رایگان {toFa(chests.freeChest.charges)}/{toFa(chests.freeChest.maxCharges)}
                    </span>
                  )}
                </div>
                <div className="flex-between" style={{ marginTop: 2, gap: 8 }}>
                  <div style={{ fontSize: 20, fontWeight: 900, color: '#fff', letterSpacing: 1.5, fontVariantNumeric: 'tabular-nums' }}>
                    {activeReadyChest
                      ? 'آمادهٔ گشودن'
                      : chests && chests.freeChest.isReady && !activeUnlockingChest
                      ? 'آمادهٔ گشودن'
                      : formatCountdownFa(primaryDisplaySec)}
                  </div>
                  {chests && chests.freeChest.isReady && (
                    <button
                      type="button"
                      disabled={chestBusy}
                      onClick={handleOpenFreeChest}
                      className="cta-luminous"
                      style={{ padding: '4px 10px', borderRadius: 999, fontSize: 10, fontWeight: 800 }}
                    >
                      گشودن رایگان
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* 4 Victory Chest Slots */}
            {chests && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                {[0, 1, 2, 3].map((slotIdx) => {
                  const slotChest = chests.victoryChests.find((c) => c.slotIndex === slotIdx);
                  if (!slotChest) {
                    return (
                      <div
                        key={slotIdx}
                        style={{
                          padding: '6px 4px',
                          borderRadius: 10,
                          border: '1px dashed rgba(255,255,255,0.14)',
                          textAlign: 'center',
                          fontSize: 9,
                          color: '#64748b'
                        }}
                      >
                        اسلات {toFa(slotIdx + 1)}
                      </div>
                    );
                  }
                  const slotRem = Math.max(0, slotChest.remainingSeconds - elapsedSinceSync);
                  const isReady = slotChest.status === 'ready' || (slotChest.status === 'unlocking' && slotRem === 0);
                  return (
                    <div
                      key={slotChest.id}
                      style={{
                        padding: '6px 4px',
                        borderRadius: 10,
                        background: isReady ? 'rgba(16,185,129,0.16)' : 'rgba(251,191,36,0.08)',
                        border: isReady
                          ? '1px solid rgba(52,211,153,0.5)'
                          : '1px solid rgba(251,191,36,0.28)',
                        textAlign: 'center',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4
                      }}
                    >
                      <span style={{ fontSize: 9, fontWeight: 800, color: '#fde68a' }}>
                        {slotChest.tierNameFa.replace('صندوقِ ', '')}
                      </span>
                      {slotChest.status === 'locked' && (
                        <button
                          type="button"
                          disabled={chestBusy}
                          onClick={() => handleStartVictoryChest(slotChest.id)}
                          style={{
                            fontSize: 9,
                            fontWeight: 700,
                            padding: '2px 4px',
                            borderRadius: 6,
                            border: '1px solid rgba(252,211,77,0.45)',
                            background: 'rgba(245,158,11,0.18)',
                            color: '#fef3c7',
                            cursor: 'pointer'
                          }}
                        >
                          آغاز
                        </button>
                      )}
                      {slotChest.status === 'unlocking' && !isReady && (
                        <>
                          <span style={{ fontSize: 9, color: '#e2e8f0', fontVariantNumeric: 'tabular-nums' }}>
                            {formatCountdownFa(slotRem)}
                          </span>
                          <button
                            type="button"
                            disabled={chestBusy}
                            onClick={() => handleSpeedupVictoryChest(slotChest.id)}
                            style={{
                              fontSize: 8,
                              fontWeight: 700,
                              padding: '2px 4px',
                              borderRadius: 6,
                              border: '1px solid rgba(56,189,248,0.45)',
                              background: 'rgba(14,165,233,0.18)',
                              color: '#bae6fd',
                              cursor: 'pointer'
                            }}
                          >
                            تسریع ({toFa(slotChest.speedupGemCost)} گوهر)
                          </button>
                        </>
                      )}
                      {isReady && (
                        <button
                          type="button"
                          disabled={chestBusy}
                          onClick={() => handleOpenVictoryChest(slotChest.id)}
                          style={{
                            fontSize: 9,
                            fontWeight: 800,
                            padding: '2px 4px',
                            borderRadius: 6,
                            border: 'none',
                            background: '#34d399',
                            color: '#020617',
                            cursor: 'pointer'
                          }}
                        >
                          گشودن
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {lastChestReward && (
              <div
                style={{
                  fontSize: 10,
                  padding: '6px 10px',
                  borderRadius: 10,
                  background: 'rgba(16,185,129,0.12)',
                  border: '1px solid rgba(52,211,153,0.32)',
                  color: '#d1fae5'
                }}
              >
                +{toFa(lastChestReward.totalTreasuryGoldAwarded)} زرِ خزانه • {lastChestReward.cosmetic.nameFa}
                {lastChestReward.cosmetic.isDuplicate && (
                  <span style={{ color: '#fde68a' }}>
                    {' '}(تکراری ← +{toFa(lastChestReward.cosmetic.duplicateGoldAwarded)} زرِ خزانه)
                  </span>
                )}
              </div>
            )}

            {chestError && (
              <div style={{ fontSize: 10, color: '#fda4af' }}>{chestError}</div>
            )}

            {/* 3D POP-OUT FACETED FARRAH JEWEL */}
            <FarrahGem3DSvg />
          </div>
        </div>

        {/* THIRD ROW: EVENT BANNER + WEEKLY FARRAH CHART */}
        <div className="sub-row-12 sub-row-event">
          {(() => {
            const evTitle = activeEvent ? activeEvent.titleFa : theme.eventTitleFa;
            const evDesc = activeEvent ? activeEvent.subtitleFa : theme.eventDescFa;
            const evPoints = activeEvent ? activeEvent.epicPoints : 1850;
            const evMaxPoints = activeEvent ? Math.max(1, activeEvent.maxPoints) : 3000;
            const evPct = Math.min(100, Math.round((evPoints / evMaxPoints) * 100));
            const evBadge = activeEvent
              ? `رویداد حماسی • ${formatEventRemainingFa(eventRemainingSec)}`
              : 'رویداد حماسی • ۴ روز و ۱۲ ساعت باقی‌مانده';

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
                        ? `رَزم ×${toFa(activeEvent.modifier.duelStakeMultiplier)}`
                        : activeEvent.modifier.utilityRentMultiplier > 1
                        ? `منابع ×${toFa(activeEvent.modifier.utilityRentMultiplier)}`
                        : 'قوانین ویژه'}
                      {activeEvent.modifier.startingHaftKhan > 0
                        ? ` • خوان ${toFa(activeEvent.modifier.startingHaftKhan)}`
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
                        const currencyLabel = m.rewardCurrency === 'farrah_gems' ? 'گوهر' : 'زرِ خزانه';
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
                                {busy ? '...' : 'دریافت'}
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
                        {formatFaBalance(evPoints)} / {formatFaBalance(evMaxPoints)} امتیاز حماسی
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
                      {liveEventLaunching ? 'در حال ورود...' : 'ورود به رَزم'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          <div
            className="tazhib-card"
            data-testid="weekly-farrah-card"
            style={{ padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
          >
            <div className="flex-between" style={{ alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8' }}>فَرّهِ این هفته (شنبه تا جمعه)</div>
                <div style={{ fontSize: 24, fontWeight: 900, color: '#fff', marginTop: 2 }}>
                  {formatFaBalance(weeklyFarrah?.totalFarrahXp ?? 0)}{' '}
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-glow)' }}>فَرّه</span>
                </div>
                {weeklyFarrah?.peakDay && (
                  <div style={{ fontSize: 10, color: '#cbd5e1', marginTop: 2 }}>
                    اوج هفته: {weeklyFarrah.peakDay.labelFa} ({formatFaBalance(weeklyFarrah.peakDay.farrahXp)} فَرّه)
                  </div>
                )}
              </div>
              {(() => {
                const growth = weeklyFarrah?.growthPercent ?? 0;
                const positive = growth >= 0;
                const sign = growth > 0 ? '+' : growth < 0 ? '-' : '';
                const arrow = growth > 0 ? ' ↑' : growth < 0 ? ' ↓' : '';
                return (
                  <span
                    data-testid="weekly-farrah-growth"
                    style={{
                      padding: '4px 10px',
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 700,
                      background: positive ? 'rgba(16,185,129,0.15)' : 'rgba(244,63,94,0.15)',
                      border: positive ? '1px solid rgba(52,211,153,0.35)' : '1px solid rgba(251,113,133,0.35)',
                      color: positive ? '#6ee7b7' : '#fda4af'
                    }}
                  >
                    {`${sign}${toFa(Math.abs(growth))}٪${arrow}`}
                  </span>
                );
              })()}
            </div>
            <WeeklyFarrahChartSvg analytics={weeklyFarrah} />
          </div>
        </div>

        {/* FOURTH ROW: HAFT-KHAN + TREASURY RELICS + RANKING */}
        <div className="sub-row-12 sub-row-bottom">
          {/* Haft-Khan Story Campaign Progress (Live 7-Node Server PvE) */}
          {(() => {
            const totalChapters = campaign?.totalChapters ?? 7;
            const currentChapter = campaign?.currentChapter ?? Math.max(1, human.haftKhan);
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
                    <img src={heroArt} alt="کارزارِ هفت‌خوان" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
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
                      کارزارِ هفت‌خوان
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
                      {toFa(completedCount)} از {toFa(totalChapters)} فتح‌شده
                    </span>
                  </div>
                  <div style={{ position: 'absolute', bottom: 8, right: 14, left: 14 }}>
                    <div style={{ fontSize: 14, fontWeight: 900, color: '#fff' }}>
                      {activeDef ? activeDef.title : 'گذر از بیشهٔ مازندران'}
                    </div>
                    {activeDef && (
                      <div style={{ fontSize: 10, color: '#fde68a', marginTop: 2, opacity: 0.9 }}>
                        {activeDef.subtitle} • {toFa(activeDef.opponentCount)} حریفِ سرور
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
                          title={ch ? `${ch.title} (${locked ? 'قفل' : done ? 'تکمیل‌شده' : 'آماده'})` : `خوان ${toFa(n)}`}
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
                        خوان {toFa(activeNode)} از {toFa(totalChapters)}
                        {activeDef?.rewardClaimed ? ' • جایزه دریافت شد' : ''}
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#fef3c7' }}>
                        {activeDef
                          ? activeDef.rewardClaimed
                            ? 'تکمیل‌شده (تکرار تمرینی)'
                            : `+${toFa(activeDef.rewardTreasuryGold)} زرِ خزانه • +${toFa(activeDef.rewardFarrahXp)} فَرّه`
                          : 'ادامهٔ سفر روی تخته'}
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
                      {campaignLaunching ? 'در حال ورود...' : activeDef?.completed ? 'تکرار خوان ←' : 'آغاز خوان ←'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Mythic Relics Inventory (گنجینه) */}
          <div
            className="tazhib-card"
            onClick={() => onOpenTreasury?.()}
            style={{ padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', cursor: 'pointer' }}
          >
            <div className="flex-between" style={{ marginBottom: 12 }}>
              <span className="gold-text" style={{ fontSize: 12, fontWeight: 900 }}>گنجینه</span>
              <span style={{ fontSize: 10, color: '#94a3b8' }}>
                {toFa(treasury?.ownedCount ?? treasurySummary?.ownedCount ?? 4)}/{toFa(treasury?.totalCount ?? treasurySummary?.totalCount ?? 80)}
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, placeItems: 'center' }}>
              {(treasury && treasury.loadout.pinnedRelicIds.length > 0
                ? treasury.loadout.pinnedRelicIds
                    .map((id) => treasury.items.find((i) => i.id === id))
                    .filter((i): i is NonNullable<typeof i> => Boolean(i))
                    .map((i) => [i.previewKey, i.nameFa] as const)
                : treasurySummary && treasurySummary.pinnedRelics.length > 0
                  ? treasurySummary.pinnedRelics.map((i) => [i.previewKey, i.nameFa] as const)
                  : [
                      ['token_rakhsh', 'رخش'],
                      ['token_simurgh', 'پر سیمرغ'],
                      ['token_jam', 'جام جم'],
                      ['token_gorz', 'گرز گاوسار'],
                      ['token_arash', 'کمان آرش'],
                      ['token_derafsh', 'درفش کاویانی']
                    ]
              ).map(([k, title], idx) => (
                <div key={`${k}-${idx}`} className="relic-slot" style={{ width: 54, height: 54, cursor: 'pointer' }} title={title}>
                  {assetUrls[k] && <img src={assetUrls[k]} alt={title} />}
                </div>
              ))}
            </div>
          </div>

          {/* Pahlavan Ranking */}
          <div className="tazhib-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div className="flex-between" style={{ marginBottom: 12 }}>
              <span className="gold-text" style={{ fontSize: 12, fontWeight: 900 }}>ردهٔ پهلوانان</span>
              <span style={{ fontSize: 10, color: 'var(--accent-glow)' }}>زنده</span>
            </div>
            <div data-testid="pahlavan-leaderboard" style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12 }}>
              {leaderboard.length > 0
                ? leaderboard.slice(0, 5).map((entry, idx) => {
                    const isMe = Boolean(currentUserId && entry.userId === currentUserId);
                    return (
                      <div
                        key={entry.userId}
                        className="flex-between"
                        style={{
                          padding: '8px 10px',
                          borderRadius: 12,
                          background: isMe ? 'var(--accent-glow-faint)' : 'rgba(255,255,255,0.03)',
                          border: isMe ? '1px solid var(--accent-glow-soft)' : '1px solid rgba(255,255,255,0.06)',
                          boxShadow: isMe ? '0 0 16px -4px var(--accent-glow-soft)' : 'none'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <span
                            style={{
                              width: 20,
                              height: 20,
                              flexShrink: 0,
                              borderRadius: '50%',
                              background: isMe
                                ? 'var(--accent-glow)'
                                : idx === 0
                                ? '#fbbf24'
                                : idx === 1
                                ? '#cbd5e1'
                                : '#b45309',
                              color: idx >= 2 && !isMe ? '#fef3c7' : '#020617',
                              fontWeight: 900,
                              fontSize: 10,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                          >
                            {toFa(entry.rank)}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: isMe ? 800 : 700, color: isMe ? '#fff' : '#e2e8f0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {entry.displayName}
                            </div>
                            <div style={{ fontSize: 9, color: '#94a3b8' }}>{entry.tierNameFa}</div>
                          </div>
                        </div>
                        <span style={{ fontWeight: 800, color: isMe ? 'var(--accent-glow)' : '#fcd34d', flexShrink: 0 }}>
                          {toFa(entry.mmr)}
                        </span>
                      </div>
                    );
                  })
                : [...state.players]
                    .sort((a, b) => b.money - a.money)
                    .map((p, idx) => {
                      const isMe = !p.isAI;
                      const tok = TOKENS.find((t) => t.id === p.tokenId);
                      return (
                        <div
                          key={p.id}
                          className="flex-between"
                          style={{
                            padding: '8px 10px',
                            borderRadius: 12,
                            background: isMe ? 'var(--accent-glow-faint)' : 'rgba(255,255,255,0.03)',
                            border: isMe ? '1px solid var(--accent-glow-soft)' : '1px solid rgba(255,255,255,0.06)',
                            boxShadow: isMe ? '0 0 16px -4px var(--accent-glow-soft)' : 'none'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span
                              style={{
                                width: 20,
                                height: 20,
                                borderRadius: '50%',
                                background: isMe
                                  ? 'var(--accent-glow)'
                                  : idx === 0
                                  ? '#fbbf24'
                                  : idx === 1
                                  ? '#cbd5e1'
                                  : '#b45309',
                                color: idx === 2 && !isMe ? '#fef3c7' : '#020617',
                                fontWeight: 900,
                                fontSize: 10,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                              }}
                            >
                              {toFa(idx + 1)}
                            </span>
                            <span style={{ fontWeight: isMe ? 800 : 700, color: isMe ? '#fff' : '#e2e8f0' }}>
                              {tok?.symbol} {p.name.replace(' (هوش مصنوعی)', '')}
                            </span>
                          </div>
                          <span style={{ fontWeight: 800, color: isMe ? 'var(--accent-glow)' : '#fcd34d' }}>
                            {toFa(p.money)}
                          </span>
                        </div>
                      );
                    })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
