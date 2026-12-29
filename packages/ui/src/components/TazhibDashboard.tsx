import React, { useEffect, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { GameState } from '@molk/contracts';
import { TOKENS } from '@molk/game-data';
import { HERO_ASSET_KEYS, TOKEN_ASSET_KEYS } from '@molk/assets';
import { toFa, type ThemePalette } from '@molk/theme';
import { t, td } from '@molk/i18n';

export interface TazhibDashboardProps {
  state: GameState;
  theme: ThemePalette;
  assetUrls: Record<string, string>;
  onEnterBoard: () => void;
  onStartNewMatch: () => void;
  onOpenEncyclopedia: () => void;
}

const FEATURED_HERO_IDS = ['rakhsh', 'derafsh', 'jam', 'arash'] as const;

const HERO_STATS: Record<string, [string, string, string, string, string]> = {
  rakhsh: ['84', '132', '67', '98', '110'],
  derafsh: ['78', '145', '94', '88', '122'],
  jam: ['74', '96', '150', '92', '140'],
  arash: ['81', '148', '89', '90', '118']
};

export const TazhibDashboard: React.FC<TazhibDashboardProps> = ({
  state,
  theme,
  assetUrls,
  onEnterBoard,
  onStartNewMatch,
  onOpenEncyclopedia
}) => {
  const { width } = useWindowDimensions();
  const isWide = width >= 960;

  const [selectedHeroId, setSelectedHeroId] = useState<string>(theme.defaultHeroId);
  const [chestSec, setChestSec] = useState(3 * 3600 + 42 * 60 + 18);

  useEffect(() => {
    setSelectedHeroId(theme.defaultHeroId);
  }, [theme.id, theme.defaultHeroId]);

  useEffect(() => {
    const timer = setInterval(() => {
      setChestSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const heroToken = TOKENS.find((t) => t.id === selectedHeroId) || TOKENS[0];
  const heroArtKey = HERO_ASSET_KEYS[heroToken.id] || heroToken.heroAssetKey;
  const heroArtUri = heroArtKey ? assetUrls[heroArtKey] : undefined;
  const humanPlayer = state.players.find((p) => !p.isAI) || state.players[0];
  const stats = (HERO_STATS[heroToken.id] || ['80', '105', '92', '96', '110']).map(toFa);

  const hh = String(Math.floor(chestSec / 3600)).padStart(2, '0');
  const mm = String(Math.floor((chestSec % 3600) / 60)).padStart(2, '0');
  const ss = String(chestSec % 60).padStart(2, '0');

  const cardSurface = {
    backgroundColor: theme.lapisPanel,
    borderColor: theme.cardBorder
  };

  const webGlow =
    Platform.OS === 'web'
      ? ({
          boxShadow: `0 18px 42px rgba(0,0,0,0.62), 0 0 28px -8px ${theme.accentSoft}`,
          backdropFilter: 'blur(14px)'
        } as Record<string, string>)
      : {};

  const eventArt = assetUrls[theme.eventTileKey] || assetUrls.tile_37_damavand;
  const sortedPlayers = [...state.players].sort((a, b) => b.money - a.money);

  return (
    <View style={[styles.grid, isWide ? styles.gridWide : styles.gridStack]}>
      {/* RIGHT COLUMN (RTL): Hero Breakout Card + Daily Khans + Achievements */}
      <View style={[styles.col, isWide && { flex: 5 }]}>
        {/* Hero Card */}
        <View style={[styles.card, cardSurface, webGlow, styles.heroCard]}>
          {/* Tazhib Top Crest */}
          <View style={[styles.crestTop, { backgroundColor: theme.lapisDeep, borderColor: theme.goldBright }]}>
            <View style={[styles.crestGem, { backgroundColor: theme.accent }]} />
          </View>

          <View style={styles.heroPortraitWrap}>
            {heroArtUri ? (
              <Image source={{ uri: heroArtUri }} style={styles.heroImg} resizeMode="cover" />
            ) : (
              <View style={[styles.heroFallback, { backgroundColor: theme.lapisDeep }]}>
                <Text style={styles.heroFallbackSym}>{heroToken.symbol}</Text>
              </View>
            )}
            <View style={[styles.heroScrim, { backgroundColor: theme.scrimSoft }]} />

            {/* Tazhib Gilded Corners */}
            <View style={[styles.tazCorner, styles.tazTR, { borderColor: theme.goldBright }]} />
            <View style={[styles.tazCorner, styles.tazTL, { borderColor: theme.goldBright }]} />

            {/* Top Floating Badges + Hero Switcher */}
            <View style={styles.heroTopRow}>
              <View style={[styles.rankPill, { borderColor: theme.goldBright, backgroundColor: theme.scrimStrong }]}>
                <Text style={[styles.rankPillText, { color: theme.goldBright }]}>{t('ui.dashboard.rankBadge')}</Text>
              </View>
              <View style={styles.heroSwitchRow}>
                {FEATURED_HERO_IDS.map((hid) => {
                  const tokItem = TOKENS.find((x) => x.id === hid);
                  if (!tokItem) return null;
                  const active = hid === selectedHeroId;
                  return (
                    <Pressable
                      key={hid}
                      onPress={() => setSelectedHeroId(hid)}
                      style={[
                        styles.heroSwitchBtn,
                        active && {
                          backgroundColor: theme.accentSoft,
                          borderColor: theme.goldBright
                        }
                      ]}
                    >
                      <Text style={[styles.heroSwitchText, active && { color: theme.goldBright }]}>
                        {tokItem.heroName.split(' ')[0].replace('\u0650', '')}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Hero Name Overlay */}
            <View style={styles.heroNameBox}>
              <Text style={[styles.heroSub, { color: theme.goldBright }]}>
                {heroToken.heroTitle} • {heroToken.motifName || t('ui.dashboard.defaultMotif')}
              </Text>
              <Text style={styles.heroTitle}>{heroToken.heroName}</Text>
            </View>
          </View>

          {/* Hero XP & 5 Mythic Stats */}
          <View style={styles.heroBody}>
            <View style={styles.xpRow}>
              <Text style={[styles.xpMain, { color: theme.goldBright }]}>
                {toFa(humanPlayer.money.toLocaleString())} <Text style={styles.xpMuted}>{t('ui.dashboard.companionGold')}</Text>
              </Text>
              <Text style={[styles.xpPct, { color: theme.accent }]}>
                {t('ui.dashboard.farrahRatio', { current: toFa(humanPlayer.farrahBadges) })}
              </Text>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: '76%', backgroundColor: theme.accent }
                ]}
              />
            </View>

            <View style={[styles.statsRow, { borderTopColor: theme.goldDim }]}>
              {[
                [t('ui.dashboard.stats.zoor'), stats[0], false],
                [t('ui.dashboard.stats.takht'), stats[1], true],
                [t('ui.dashboard.stats.kherad'), stats[2], false],
                [t('ui.dashboard.stats.paydari'), stats[3], false],
                [t('ui.dashboard.stats.farrah'), stats[4], false]
              ].map(([label, val, highlight]) => (
                <View
                  key={String(label)}
                  style={[
                    styles.statBox,
                    highlight
                      ? { backgroundColor: theme.accentFaint, borderColor: theme.cardBorderStrong }
                      : { backgroundColor: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.08)' }
                  ]}
                >
                  <Text style={[styles.statLabel, highlight && { color: theme.accent }]}>{label}</Text>
                  <Text style={[styles.statVal, highlight && { color: '#FFFFFF' }]}>{val}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* 3D Pop-Out Simurgh Coin */}
          <View
            style={[
              styles.popCoin,
              {
                borderColor: '#FFF3C4',
                backgroundColor: theme.goldDeep
              },
              Platform.OS === 'web'
                ? ({ boxShadow: `0 12px 24px rgba(0,0,0,0.8), 0 0 20px ${theme.goldDim}` } as Record<string, string>)
                : {}
            ]}
          >
            <View style={[styles.popCoinInner, { borderColor: theme.goldBright, backgroundColor: theme.gold }]}>
              <Text style={styles.popCoinText}>🦅</Text>
            </View>
          </View>
        </View>

        {/* Daily Khans */}
        <View style={[styles.card, cardSurface, webGlow]}>
          <View style={styles.cardHeaderRow}>
            <Text style={[styles.cardTitle, { color: theme.goldBright }]}>{t('ui.dashboard.dailyKhansTitle')}</Text>
            <Text style={styles.cardMeta}>{t('ui.dashboard.dailyKhansMeta')}</Text>
          </View>
          <View style={styles.questGrid}>
            {[
              { title: t('ui.dashboard.q1Title'), sub: t('ui.dashboard.q1Sub'), reward: t('ui.dashboard.q1Reward'), done: true, pct: '100%', img: assetUrls.tile_27_simurgh },
              { title: t('ui.dashboard.q2Title'), sub: t('ui.dashboard.q2Sub'), reward: t('ui.dashboard.q2Reward'), done: true, pct: '100%', img: assetUrls.tile_39_persepolis },
              { title: t('ui.dashboard.q3Title'), sub: t('ui.dashboard.q3Sub'), reward: t('ui.dashboard.q3Reward'), done: false, pct: '38%', img: assetUrls.tile_14_dezh_sepid }
            ].map((q) => (
              <Pressable
                key={q.title}
                onPress={onEnterBoard}
                style={[
                  styles.questTile,
                  { borderColor: q.done ? theme.cardBorder : theme.accent }
                ]}
              >
                {q.img && <Image source={{ uri: q.img }} style={styles.fillImg} resizeMode="cover" />}
                <View style={styles.questScrim} />
                <View style={styles.questTop}>
                  <View style={styles.rewardChip}>
                    <Text style={[styles.rewardText, { color: theme.goldBright }]}>{q.reward}</Text>
                  </View>
                  <View
                    style={[
                      styles.questBadge,
                      { backgroundColor: q.done ? theme.success : theme.accent }
                    ]}
                  >
                    <Text style={styles.questBadgeText}>{q.done ? '✓' : t('ui.dashboard.questActive')}</Text>
                  </View>
                </View>
                <View style={styles.questBottom}>
                  <Text style={styles.questTitle}>{q.title}</Text>
                  <Text style={styles.questSub}>{q.sub}</Text>
                  <View style={styles.miniBar}>
                    <View
                      style={[
                        styles.miniBarFill,
                        { width: q.pct as `${number}%`, backgroundColor: q.done ? theme.success : theme.accent }
                      ]}
                    />
                  </View>
                </View>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Achievements Ribbon */}
        <View style={[styles.card, cardSurface, webGlow, styles.achRow]}>
          <View>
            <Text style={[styles.cardMeta, { color: theme.goldBright }]}>{t('ui.dashboard.achievementsLabel')}</Text>
            <Text style={[styles.achBig, { color: theme.goldBright }]}>
              {t('ui.dashboard.achievementsCount')} <Text style={styles.achTotal}>{t('ui.dashboard.achievementsTotal')}</Text>
            </Text>
          </View>
          <View style={styles.achIcons}>
            {[
              { key: 'token_gorz', label: t('ui.dashboard.achDivkosh') },
              { key: 'token_arash', label: t('ui.dashboard.achMarzafarin') },
              { key: 'token_simurgh', label: t('ui.dashboard.achSimurghyar') }
            ].map((a) => (
              <View key={a.label} style={styles.achItem}>
                <View style={[styles.relicRing, { borderColor: theme.goldBright }]}>
                  {assetUrls[a.key] ? (
                    <Image source={{ uri: assetUrls[a.key] }} style={styles.relicImg} resizeMode="cover" />
                  ) : (
                    <Text style={styles.relicEmoji}>✦</Text>
                  )}
                </View>
                <Text style={styles.achLabel}>{a.label}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      {/* LEFT COLUMN (RTL): Counters + League + Event Banner + Haft-Khan + Relics + Ranking */}
      <View style={[styles.col, isWide && { flex: 7 }]}>
        {/* Top Row: Gold + Farrah Gems + Season */}
        <View style={styles.row3}>
          <View style={[styles.card, cardSurface, webGlow, styles.metricCard]}>
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.metricLabel, { color: theme.goldBright }]}>{t('ui.dashboard.goldLabel')}</Text>
              <Text style={styles.metricIcon}>🪙</Text>
            </View>
            <Text style={[styles.metricVal, { color: theme.goldBright }]}>{t('ui.dashboard.goldSample')}</Text>
          </View>

          <View style={[styles.card, cardSurface, webGlow, styles.metricCard]}>
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.metricLabel, { color: theme.accent }]}>{t('ui.dashboard.gemsLabel')}</Text>
              <Text style={styles.metricIcon}>💎</Text>
            </View>
            <Text style={[styles.metricVal, { color: '#FFFFFF' }]}>{t('ui.dashboard.gemsSample')}</Text>
          </View>

          <View style={[styles.card, cardSurface, webGlow, styles.seasonCard]}>
            {assetUrls.tile_27_simurgh && (
              <Image source={{ uri: assetUrls.tile_27_simurgh }} style={[styles.fillImg, { opacity: 0.42 }]} resizeMode="cover" />
            )}
            <View style={[styles.questScrim, { opacity: 0.65 }]} />
            <View style={styles.seasonInner}>
              <Text style={[styles.seasonTag, { color: theme.goldBright }]}>{t('ui.dashboard.seasonTag')}</Text>
              <Text style={styles.seasonTitle}>{t('ui.dashboard.seasonTitle')}</Text>
              <View style={styles.miniBar}>
                <View style={[styles.miniBarFill, { width: '48%', backgroundColor: theme.goldBright }]} />
              </View>
            </View>
          </View>
        </View>

        {/* Second Row: League + Chest Timer */}
        <View style={styles.row2}>
          <View style={[styles.card, cardSurface, webGlow, styles.leagueCard]}>
            <View style={[styles.leagueEmblem, { borderColor: theme.goldBright, backgroundColor: theme.accentFaint }]}>
              <Text style={styles.leagueEmoji}>👑</Text>
            </View>
            <View style={{ flex: 1, gap: 6 }}>
              <View style={styles.cardHeaderRow}>
                <View>
                  <Text style={styles.cardMeta}>{t('ui.dashboard.leagueLabel')}</Text>
                  <Text style={[styles.leagueName, { color: theme.goldBright }]}>{t('ui.dashboard.leagueName')}</Text>
                </View>
                <View style={[styles.leagueChip, { borderColor: theme.cardBorder, backgroundColor: theme.accentFaint }]}>
                  <Text style={[styles.leagueChipText, { color: theme.goldBright }]}>{t('ui.dashboard.leagueNext')}</Text>
                </View>
              </View>
              <View style={styles.segRow}>
                <View style={[styles.segBar, { backgroundColor: theme.accent }]} />
                <View style={[styles.segBar, { backgroundColor: theme.accent }]} />
                <View style={[styles.segBar, { backgroundColor: theme.goldBright, opacity: 0.7 }]} />
                <View style={[styles.segBar, { backgroundColor: 'rgba(255,255,255,0.12)' }]} />
              </View>
            </View>
          </View>

          <View style={[styles.card, cardSurface, webGlow, styles.chestCard]}>
            <View style={[styles.relicRingLg, { borderColor: theme.goldBright }]}>
              {assetUrls.token_jam ? (
                <Image source={{ uri: assetUrls.token_jam }} style={styles.relicImg} resizeMode="cover" />
              ) : (
                <Text style={styles.leagueEmoji}>🏆</Text>
              )}
            </View>
            <View>
              <Text style={[styles.cardMeta, { color: theme.goldBright }]}>{t('ui.dashboard.chestTitle')}</Text>
              <Text style={styles.timerVal}>{toFa(`${hh}:${mm}:${ss}`)}</Text>
            </View>
          </View>
        </View>

        {/* Hero Event Banner (Changes dynamically with theme!) */}
        <View style={[styles.card, cardSurface, webGlow, styles.eventCard]}>
          {eventArt && <Image source={{ uri: eventArt }} style={styles.fillImg} resizeMode="cover" />}
          <View style={[styles.eventScrim, { backgroundColor: theme.scrimSoft }]} />
          <View style={styles.eventInner}>
            <View style={[styles.eventPill, { borderColor: theme.goldBright, backgroundColor: theme.scrimStrong }]}>
              <Text style={[styles.eventPillText, { color: theme.goldBright }]}>
                {t('ui.dashboard.eventPill')}
              </Text>
            </View>
            <View style={{ gap: 8 }}>
              <Text style={styles.eventTitle}>{td(theme.eventTitleKey)}</Text>
              <Text style={styles.eventDesc}>{td(theme.eventDescKey)}</Text>
              <View style={styles.eventActions}>
                <Pressable
                  onPress={onEnterBoard}
                  style={[
                    styles.ctaBtn,
                    { backgroundColor: theme.goldBright },
                    Platform.OS === 'web'
                      ? ({ boxShadow: `0 0 24px ${theme.accentSoft}` } as Record<string, string>)
                      : {}
                  ]}
                >
                  <Text style={[styles.ctaBtnText, { color: theme.ctaText }]}>{t('ui.dashboard.enterBoard')}</Text>
                </Pressable>
                <Pressable
                  onPress={onStartNewMatch}
                  style={[styles.secondaryBtn, { borderColor: theme.goldBright, backgroundColor: theme.scrimStrong }]}
                >
                  <Text style={[styles.secondaryBtnText, { color: theme.textLight }]}>{t('ui.dashboard.newMatch')}</Text>
                </Pressable>
                <Pressable
                  onPress={onOpenEncyclopedia}
                  style={[styles.secondaryBtn, { borderColor: theme.cardBorder, backgroundColor: theme.scrimStrong }]}
                >
                  <Text style={[styles.secondaryBtnText, { color: theme.goldBright }]}>{t('ui.dashboard.encyclopedia')}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>

        {/* Bottom Row: Haft-Khan Story + Treasury Relics + Live Ranking */}
        <View style={styles.row3Bottom}>
          {/* Haft-Khan */}
          <View style={[styles.card, cardSurface, webGlow, styles.haftCard]}>
            <Text style={[styles.cardTitle, { color: theme.goldBright }]}>{t('ui.dashboard.haftKhanTitle')}</Text>
            <Text style={styles.cardMeta}>{t('ui.dashboard.haftKhanMeta', { step: toFa(Math.max(1, humanPlayer.haftKhan)) })}</Text>
            <View style={styles.nodesRow}>
              {[1, 2, 3, 4, 5, 6, 7].map((n) => {
                const done = n <= humanPlayer.haftKhan;
                const active = n === Math.max(1, humanPlayer.haftKhan);
                return (
                  <View
                    key={n}
                    style={[
                      styles.nodeCircle,
                      done && { backgroundColor: theme.accent, borderColor: '#FFF' },
                      active && { backgroundColor: theme.goldBright, borderColor: '#FFF', transform: [{ scale: 1.15 }] }
                    ]}
                  >
                    <Text style={[styles.nodeText, (done || active) && { color: theme.ctaText }]}>{toFa(n)}</Text>
                  </View>
                );
              })}
            </View>
            <Pressable
              onPress={onEnterBoard}
              style={[styles.miniCta, { borderColor: theme.cardBorderStrong, backgroundColor: theme.accentFaint }]}
            >
              <Text style={[styles.miniCtaText, { color: theme.accent }]}>{t('ui.dashboard.continueJourney')}</Text>
            </Pressable>
          </View>

          {/* Relics Grid */}
          <View style={[styles.card, cardSurface, webGlow, styles.relicsCard]}>
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.cardTitle, { color: theme.goldBright }]}>{t('ui.dashboard.treasuryTitle')}</Text>
              <Text style={styles.cardMeta}>{t('ui.dashboard.treasuryCount')}</Text>
            </View>
            <View style={styles.relicsGrid}>
              {['token_rakhsh', 'token_simurgh', 'token_jam', 'token_gorz', 'token_arash', 'token_derafsh'].map((k) => (
                <View key={k} style={[styles.relicRing, { borderColor: theme.goldBright }]}>
                  {assetUrls[k] ? (
                    <Image source={{ uri: assetUrls[k] }} style={styles.relicImg} resizeMode="cover" />
                  ) : (
                    <Text style={styles.relicEmoji}>✦</Text>
                  )}
                </View>
              ))}
            </View>
          </View>

          {/* Live Player Ranking */}
          <View style={[styles.card, cardSurface, webGlow, styles.rankCard]}>
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.cardTitle, { color: theme.goldBright }]}>{t('ui.dashboard.rankingTitle')}</Text>
              <Text style={[styles.cardMeta, { color: theme.accent }]}>{t('ui.dashboard.rankingLive')}</Text>
            </View>
            <View style={{ gap: 6 }}>
              {sortedPlayers.map((p, idx) => {
                const tok = TOKENS.find((t) => t.id === p.tokenId) || TOKENS[0];
                const tokArt = assetUrls[TOKEN_ASSET_KEYS[p.tokenId]];
                return (
                  <View
                    key={p.id}
                    style={[
                      styles.rankRow,
                      !p.isAI && { backgroundColor: theme.accentFaint, borderColor: theme.cardBorderStrong }
                    ]}
                  >
                    <View style={styles.rankLeft}>
                      <View
                        style={[
                          styles.rankBadge,
                          {
                            backgroundColor:
                              idx === 0 ? theme.goldBright : idx === 1 ? '#CBD5E1' : theme.accent
                          }
                        ]}
                      >
                        <Text style={styles.rankBadgeNum}>{toFa(idx + 1)}</Text>
                      </View>
                      {tokArt ? (
                        <Image source={{ uri: tokArt }} style={styles.rankAvatar} resizeMode="cover" />
                      ) : (
                        <Text>{tok.symbol}</Text>
                      )}
                      <Text numberOfLines={1} style={styles.rankName}>
                        {p.name.replace(t('ui.dashboard.aiSuffix'), '')}
                      </Text>
                    </View>
                    <Text style={[styles.rankMoney, { color: theme.goldBright }]}>{toFa(p.money)}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  grid: { gap: 18, width: '100%' },
  gridWide: { flexDirection: 'row-reverse', alignItems: 'flex-start' },
  gridStack: { flexDirection: 'column' },
  col: { gap: 16, width: '100%' },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 10,
    position: 'relative'
  },
  heroCard: { padding: 0, overflow: 'visible' },
  crestTop: {
    position: 'absolute',
    top: -10,
    alignSelf: 'center',
    zIndex: 20,
    width: 66,
    height: 18,
    borderRadius: 12,
    borderWidth: 1.4,
    alignItems: 'center',
    justifyContent: 'center'
  },
  crestGem: {
    width: 10,
    height: 10,
    borderRadius: 2,
    transform: [{ rotate: '45deg' }]
  },
  heroPortraitWrap: {
    height: 310,
    borderTopLeftRadius: 19,
    borderTopRightRadius: 19,
    overflow: 'hidden',
    position: 'relative'
  },
  heroImg: { ...StyleSheet.absoluteFillObject },
  heroFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  heroFallbackSym: { fontSize: 64 },
  heroScrim: { ...StyleSheet.absoluteFillObject },
  tazCorner: {
    position: 'absolute',
    width: 34,
    height: 34,
    top: 10,
    opacity: 0.78
  },
  tazTR: { right: 10, borderTopWidth: 2, borderRightWidth: 2, borderTopRightRadius: 12 },
  tazTL: { left: 10, borderTopWidth: 2, borderLeftWidth: 2, borderTopLeftRadius: 12 },
  heroTopRow: {
    position: 'absolute',
    top: 16,
    left: 14,
    right: 14,
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6
  },
  rankPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 1
  },
  rankPillText: { fontSize: 11, fontWeight: '800' },
  heroSwitchRow: { flexDirection: 'row-reverse', gap: 4, flexWrap: 'wrap' },
  heroSwitchBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)'
  },
  heroSwitchText: { color: '#E2E8F0', fontSize: 10, fontWeight: '700' },
  heroNameBox: {
    position: 'absolute',
    bottom: 12,
    left: 16,
    right: 16
  },
  heroSub: { fontSize: 11, fontWeight: '700', textAlign: 'right' },
  heroTitle: { color: '#FFF6DC', fontSize: 28, fontWeight: '900', textAlign: 'right' },
  heroBody: { padding: 16, gap: 10 },
  xpRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  xpMain: { fontSize: 12.5, fontWeight: '800' },
  xpMuted: { color: '#94A3B8', fontSize: 11, fontWeight: '600' },
  xpPct: { fontSize: 11.5, fontWeight: '800' },
  progressTrack: {
    height: 8,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden'
  },
  progressFill: { height: '100%', borderRadius: 99 },
  statsRow: {
    flexDirection: 'row-reverse',
    gap: 6,
    paddingTop: 10,
    borderTopWidth: 1
  },
  statBox: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 6,
    alignItems: 'center'
  },
  statLabel: { color: '#94A3B8', fontSize: 10, fontWeight: '700' },
  statVal: { color: '#FDE68A', fontSize: 14, fontWeight: '900', marginTop: 2 },
  popCoin: {
    position: 'absolute',
    bottom: -18,
    right: -12,
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 25
  },
  popCoinInner: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center'
  },
  popCoinText: { fontSize: 22 },
  cardHeaderRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 13.5, fontWeight: '900' },
  cardMeta: { color: '#94A3B8', fontSize: 10.5, fontWeight: '600' },
  questGrid: { flexDirection: 'row-reverse', gap: 8 },
  questTile: {
    flex: 1,
    height: 140,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1.5,
    position: 'relative',
    justifyContent: 'space-between',
    padding: 8
  },
  fillImg: { ...StyleSheet.absoluteFillObject },
  questScrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(4,8,20,0.58)' },
  questTop: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', zIndex: 2 },
  rewardChip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 99,
    backgroundColor: 'rgba(0,0,0,0.65)'
  },
  rewardText: { fontSize: 9.5, fontWeight: '800' },
  questBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 99 },
  questBadgeText: { color: '#06131C', fontSize: 9, fontWeight: '900' },
  questBottom: { zIndex: 2, gap: 2 },
  questTitle: { color: '#FFF', fontSize: 11.5, fontWeight: '800', textAlign: 'right' },
  questSub: { color: '#CBD5E1', fontSize: 9.5, textAlign: 'right' },
  miniBar: { height: 4, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden', marginTop: 3 },
  miniBarFill: { height: '100%', borderRadius: 99 },
  achRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  achBig: { fontSize: 22, fontWeight: '900' },
  achTotal: { fontSize: 11.5, color: '#94A3B8', fontWeight: '600' },
  achIcons: { flexDirection: 'row-reverse', gap: 10 },
  achItem: { alignItems: 'center', gap: 3 },
  achLabel: { color: '#CBD5E1', fontSize: 9.5, fontWeight: '700' },
  relicRing: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0A1224'
  },
  relicRingLg: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0A1224'
  },
  relicImg: { width: '100%', height: '100%' },
  relicEmoji: { fontSize: 18, color: '#FDE68A' },
  row3: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12 },
  metricCard: { flex: 1, minWidth: 140, justifyContent: 'space-between', paddingVertical: 14 },
  metricLabel: { fontSize: 11.5, fontWeight: '800' },
  metricIcon: { fontSize: 18 },
  metricVal: { fontSize: 24, fontWeight: '900', textAlign: 'right' },
  seasonCard: { flex: 1, minWidth: 160, padding: 0, overflow: 'hidden', minHeight: 92 },
  seasonInner: { padding: 12, flex: 1, justifyContent: 'space-between', zIndex: 2 },
  seasonTag: { fontSize: 10, fontWeight: '800', textAlign: 'right' },
  seasonTitle: { color: '#FFF', fontSize: 13.5, fontWeight: '900', textAlign: 'right' },
  row2: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12 },
  leagueCard: { flex: 1.5, minWidth: 240, flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  leagueEmblem: { width: 48, height: 48, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  leagueEmoji: { fontSize: 22 },
  leagueName: { fontSize: 15, fontWeight: '900', textAlign: 'right' },
  leagueChip: { borderRadius: 99, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 3 },
  leagueChipText: { fontSize: 9.5, fontWeight: '700' },
  segRow: { flexDirection: 'row-reverse', gap: 4 },
  segBar: { flex: 1, height: 6, borderRadius: 99 },
  chestCard: { flex: 1, minWidth: 190, flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  timerVal: { color: '#FFF', fontSize: 20, fontWeight: '900', textAlign: 'right' },
  eventCard: { padding: 0, overflow: 'hidden', minHeight: 215 },
  eventScrim: { ...StyleSheet.absoluteFillObject },
  eventInner: { flex: 1, padding: 18, justifyContent: 'space-between', zIndex: 2 },
  eventPill: { alignSelf: 'flex-start', borderRadius: 99, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
  eventPillText: { fontSize: 10.5, fontWeight: '800' },
  eventTitle: { color: '#FFF8E7', fontSize: 22, fontWeight: '900', textAlign: 'right' },
  eventDesc: { color: '#E2E8F0', fontSize: 12, textAlign: 'right' },
  eventActions: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  ctaBtn: { borderRadius: 99, paddingHorizontal: 18, paddingVertical: 10 },
  ctaBtnText: { fontSize: 12.5, fontWeight: '900' },
  secondaryBtn: { borderRadius: 99, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10 },
  secondaryBtnText: { fontSize: 12, fontWeight: '800' },
  row3Bottom: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12 },
  haftCard: { flex: 1.3, minWidth: 210, justifyContent: 'space-between' },
  nodesRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginVertical: 6 },
  nodeCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  nodeText: { color: '#CBD5E1', fontSize: 10, fontWeight: '900' },
  miniCta: { borderRadius: 10, borderWidth: 1, paddingVertical: 7, alignItems: 'center' },
  miniCtaText: { fontSize: 11, fontWeight: '800' },
  relicsCard: { flex: 0.9, minWidth: 135 },
  relicsGrid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  rankCard: { flex: 1.2, minWidth: 190 },
  rankRow: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    backgroundColor: 'rgba(255,255,255,0.03)'
  },
  rankLeft: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6, flex: 1 },
  rankBadge: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  rankBadgeNum: { color: '#06131C', fontSize: 10, fontWeight: '900' },
  rankAvatar: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  rankName: { color: '#F8FAFC', fontSize: 11, fontWeight: '700', flexShrink: 1 },
  rankMoney: { fontSize: 11.5, fontWeight: '900' }
});
