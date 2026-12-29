import React, { useEffect, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions
} from 'react-native';
import { COLOR_GROUPS, TILES, TOKENS } from '@molk/game-data';
import type { GameState, PlayerIntent } from '@molk/contracts';
import {
  MAX_CYCLES,
  RAILROAD_TILES,
  canBuildOnTile,
  createGame,
  currentPlayer,
  dispatchIntent,
  stepAI
} from '@molk/engine';
import { HERO_ASSET_KEYS, TILE_ASSET_KEYS, TOKEN_ASSET_KEYS, syncRemoteAssetPack, type AssetPackProgress } from '@molk/assets';
import { getTheme, toFa, type ThemeId } from '@molk/theme';
import { t, td } from '@molk/i18n';
import { AssetLoaderOverlay } from './AssetLoaderOverlay.tsx';
import { GameBoard } from './GameBoard.tsx';
import { TazhibDashboard } from './TazhibDashboard.tsx';
import { ContextualCoachBanner } from '../guide/ContextualCoachBanner.tsx';
import { EncyclopediaModal } from '../guide/EncyclopediaModal.tsx';
import { FirstTurnSpotlight } from '../guide/FirstTurnSpotlight.tsx';

export interface MolkGameShellProps {
  assetPackBaseUrl?: string;
  apiBaseUrl?: string;
  initialView?: 'dashboard' | 'board';
  initialTheme?: ThemeId;
}

type AppView = 'dashboard' | 'board';

function makeDefaultMatch(): GameState {
  return createGame({
    mode: 'advanced',
    players: [
      { id: 'p1', name: t('ui.shell.p1Name'), tokenId: 'rakhsh', isAI: false },
      { id: 'p2', name: t('ui.shell.p2Name'), tokenId: 'bazuband', isAI: true, aiDifficulty: 'normal' },
      { id: 'p3', name: t('ui.shell.p3Name'), tokenId: 'jam', isAI: true, aiDifficulty: 'master' },
      { id: 'p4', name: t('ui.shell.p4Name'), tokenId: 'siavash', isAI: true, aiDifficulty: 'normal' }
    ]
  });
}

function readStoredTheme(fallback: ThemeId): ThemeId {
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem('molk_theme');
      if (saved === 'lapis' || saved === 'atash') return saved;
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export const MolkGameShell: React.FC<MolkGameShellProps> = ({
  assetPackBaseUrl = '/assets/pack',
  apiBaseUrl = 'http://127.0.0.1:5000',
  initialView = 'dashboard',
  initialTheme = 'lapis'
}) => {
  const { width, height } = useWindowDimensions();
  const isWide = width >= 980;

  const [themeId, setThemeId] = useState<ThemeId>(() => readStoredTheme(initialTheme));
  const [activeView, setActiveView] = useState<AppView>(initialView);
  const theme = getTheme(themeId);

  const [assetsReady, setAssetsReady] = useState(false);
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});
  const [assetProgress, setAssetProgress] = useState<AssetPackProgress>({
    loaded: 0,
    total: 1,
    percent: 0,
    currentFile: 'manifest.json',
    offlineFallback: false
  });

  const [state, setState] = useState<GameState>(() => makeDefaultMatch());
  const [, setTick] = useState(0);
  const [selectedTileId, setSelectedTileId] = useState(39);
  const [coachEnabled, setCoachEnabled] = useState(true);
  const [showSpotlight, setShowSpotlight] = useState(true);
  const [showEncyclopedia, setShowEncyclopedia] = useState(false);
  const [showManageModal, setShowManageModal] = useState(false);

  const toggleTheme = (next: ThemeId) => {
    setThemeId(next);
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('molk_theme', next);
      }
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    let active = true;
    syncRemoteAssetPack(assetPackBaseUrl, (p) => {
      if (active) setAssetProgress(p);
    }).then((res) => {
      if (!active) return;
      setAssetUrls(res.urls);
      setTimeout(() => {
        if (active) setAssetsReady(true);
      }, 220);
    });
    return () => {
      active = false;
    };
  }, [assetPackBaseUrl]);

  const send = (intent: PlayerIntent) => {
    if (dispatchIntent(state, intent)) {
      setSelectedTileId(currentPlayer(state).position);
      setTick((t) => t + 1);
    }
  };

  // Local Offline AI loop (only ticks while playing on board)
  useEffect(() => {
    if (!assetsReady || activeView !== 'board' || state.phase === 'game_over') return;
    const active = currentPlayer(state);
    const auctionAi =
      state.phase === 'auction' &&
      state.auction &&
      state.players.find((p) => p.id === state.auction!.eligibleIds[state.auction!.turnCursor])?.isAI;
    const duelAi =
      state.phase === 'duel_resolve' &&
      state.activeDuel &&
      state.players.find((p) => p.id === state.activeDuel!.challengerId)?.isAI;

    if (active.isAI || auctionAi || duelAi) {
      const timer = setTimeout(() => {
        if (stepAI(state)) {
          setSelectedTileId(currentPlayer(state).position);
          setTick((t) => t + 1);
        }
      }, 480);
      return () => clearTimeout(timer);
    }
  });

  if (!assetsReady) {
    return (
      <AssetLoaderOverlay
        progress={assetProgress}
        heroUrl={assetUrls.hero_rostam}
        onContinueOffline={() => setAssetsReady(true)}
      />
    );
  }

  const player = currentPlayer(state);
  const humanPlayer = state.players.find((p) => !p.isAI) || state.players[0];
  const token = TOKENS.find((t) => t.id === player.tokenId) || TOKENS[0];
  const humanToken = TOKENS.find((t) => t.id === humanPlayer.tokenId) || TOKENS[0];
  const heroPortrait = assetUrls[HERO_ASSET_KEYS[humanToken.id] || 'hero_rostam'];
  const boardSize = isWide
    ? Math.min(720, Math.floor(height - 96), Math.floor(width - 410))
    : Math.min(540, Math.floor(width - 24));
  const selectedTile = TILES[selectedTileId] || TILES[0];
  const selectedProp = state.properties[selectedTileId];
  const selectedGroup = selectedTile.group ? COLOR_GROUPS[selectedTile.group] : null;
  const selectedTileArt = assetUrls[TILE_ASSET_KEYS[selectedTile.id]];

  const webCardShadow =
    Platform.OS === 'web'
      ? ({
          boxShadow: `0 18px 42px rgba(0,0,0,0.6), 0 0 26px -8px ${theme.accentSoft}`,
          backdropFilter: 'blur(14px)'
        } as Record<string, string>)
      : {};

  const webBgGrad =
    Platform.OS === 'web'
      ? ({
          backgroundImage:
            theme.id === 'lapis'
              ? 'radial-gradient(ellipse 65% 45% at 85% 0%, rgba(27,228,212,0.18), transparent 65%), radial-gradient(ellipse 55% 45% at 10% 90%, rgba(244,200,91,0.14), transparent 65%)'
              : 'radial-gradient(ellipse 65% 45% at 85% 0%, rgba(255,86,56,0.22), transparent 65%), radial-gradient(ellipse 55% 45% at 10% 90%, rgba(255,196,77,0.16), transparent 65%)'
        } as Record<string, string>)
      : {};

  const handleNewMatch = () => {
    setState(makeDefaultMatch());
    setSelectedTileId(39);
    setActiveView('board');
  };

  const centerNode = (
    <View style={styles.centerInner}>
      <View style={styles.centerTop}>
        <Text style={[styles.brandTitle, { color: theme.goldBright }]}>{t('ui.shell.brand')}</Text>
        <View style={[styles.cycleChip, { borderColor: theme.goldDim, backgroundColor: theme.scrimStrong }]}>
          <Text style={[styles.cycleText, { color: theme.goldBright }]}>
            {t('ui.shell.cycle', { current: toFa(Math.min(state.cycle, MAX_CYCLES)), max: toFa(MAX_CYCLES) })}
          </Text>
        </View>
      </View>

      {/* Active Turn & Glowing Dice */}
      <View
        style={[
          styles.turnCard,
          { backgroundColor: theme.scrimStrong, borderColor: theme.cardBorder }
        ]}
      >
        <Text style={[styles.turnTitle, { color: theme.goldBright }]}>
          {token.symbol} {player.name}
        </Text>
        <View style={styles.diceRow}>
          <View
            style={[
              styles.dieBox,
              {
                backgroundColor: theme.lapisDeep,
                borderColor: theme.goldBright
              },
              Platform.OS === 'web' &&
                ({ boxShadow: `0 6px 14px rgba(0,0,0,0.7), 0 0 14px ${theme.accentSoft}` } as Record<string, string>)
            ]}
          >
            <Text style={styles.dieText}>{toFa(state.lastDice[0])}</Text>
          </View>
          <View
            style={[
              styles.dieBox,
              {
                backgroundColor: theme.lapisDeep,
                borderColor: theme.goldBright
              },
              Platform.OS === 'web' &&
                ({ boxShadow: `0 6px 14px rgba(0,0,0,0.7), 0 0 14px ${theme.accentSoft}` } as Record<string, string>)
            ]}
          >
            <Text style={styles.dieText}>{toFa(state.lastDice[1])}</Text>
          </View>
          <Text style={[styles.sumText, { color: theme.accent }]}>
            {t('ui.shell.sum', { total: toFa(state.lastDice[0] + state.lastDice[1] + state.movementShift) })}
          </Text>
        </View>

        {!player.isAI && state.phase !== 'game_over' && (
          <View style={styles.btnWrap}>
            {state.phase === 'pre_roll' && !player.inJail && (
              <>
                <Pressable
                  style={[styles.btnGold, { backgroundColor: theme.goldBright }]}
                  onPress={() => send({ type: 'START_ROLL' })}
                >
                  <Text style={[styles.btnGoldText, { color: theme.ctaText }]}>{t('ui.shell.roll')}</Text>
                </Pressable>
                {player.tokenId === 'arash' &&
                  player.powerReady &&
                  (RAILROAD_TILES as readonly number[]).includes(player.position) && (
                    <Pressable
                      style={[styles.btnTeal, { backgroundColor: theme.accent }]}
                      onPress={() => {
                        const target = RAILROAD_TILES.find((id) => id !== player.position)!;
                        send({ type: 'FLY_ARASH', targetRailroadId: target });
                      }}
                    >
                      <Text style={[styles.btnGoldText, { color: theme.ctaText }]}>{t('ui.shell.arashFly')}</Text>
                    </Pressable>
                  )}
              </>
            )}

            {state.phase === 'pre_roll' && player.inJail && (
              <>
                <Pressable
                  style={[styles.btnGold, { backgroundColor: theme.goldBright }]}
                  onPress={() => send({ type: 'START_ROLL' })}
                >
                  <Text style={[styles.btnGoldText, { color: theme.ctaText }]}>{t('ui.shell.jailRoll')}</Text>
                </Pressable>
                {player.money >= 50 && (
                  <Pressable
                    style={[styles.btnTeal, { backgroundColor: theme.accent }]}
                    onPress={() => send({ type: 'LEAVE_JAIL', method: 'pay' })}
                  >
                    <Text style={[styles.btnGoldText, { color: theme.ctaText }]}>{t('ui.shell.jailPay')}</Text>
                  </Pressable>
                )}
              </>
            )}

            {state.phase === 'dice_decision' && (
              <>
                <Pressable
                  style={[styles.btnGold, { backgroundColor: theme.goldBright }]}
                  onPress={() => send({ type: 'CONFIRM_DICE_MOVE' })}
                >
                  <Text style={[styles.btnGoldText, { color: theme.ctaText }]}>
                    {t('ui.shell.move', { total: toFa(state.lastDice[0] + state.lastDice[1] + state.movementShift) })}
                  </Text>
                </Pressable>
                {player.farrahRerollReady && (
                  <>
                    <Pressable style={[styles.btnOutline, { borderColor: theme.goldDim }]} onPress={() => send({ type: 'USE_FARRAH_REROLL', dieIndex: 0 })}>
                      <Text style={styles.btnLightText}>{t('ui.shell.reroll1')}</Text>
                    </Pressable>
                    <Pressable style={[styles.btnOutline, { borderColor: theme.goldDim }]} onPress={() => send({ type: 'USE_FARRAH_REROLL', dieIndex: 1 })}>
                      <Text style={styles.btnLightText}>{t('ui.shell.reroll2')}</Text>
                    </Pressable>
                  </>
                )}
                {player.tokenId === 'rakhsh' && player.powerReady && (
                  <>
                    <Pressable style={[styles.btnOutline, { borderColor: theme.goldDim }]} onPress={() => send({ type: 'USE_RAKHSH_SHIFT', delta: 1 })}>
                      <Text style={styles.btnLightText}>{t('ui.shell.shiftPlus')}</Text>
                    </Pressable>
                    <Pressable style={[styles.btnOutline, { borderColor: theme.goldDim }]} onPress={() => send({ type: 'USE_RAKHSH_SHIFT', delta: -1 })}>
                      <Text style={styles.btnLightText}>{t('ui.shell.shiftMinus')}</Text>
                    </Pressable>
                  </>
                )}
              </>
            )}

            {state.phase === 'landed_unowned' && (
              <>
                <Pressable
                  style={[styles.btnGold, { backgroundColor: theme.goldBright }]}
                  onPress={() => send({ type: 'BUY_PROPERTY' })}
                >
                  <Text style={[styles.btnGoldText, { color: theme.ctaText }]}>
                    {t('ui.shell.buy', { price: toFa(TILES[player.position].price || 0) })}
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.btnCrimson, { backgroundColor: theme.crimson }]}
                  onPress={() => send({ type: 'DECLINE_TO_AUCTION' })}
                >
                  <Text style={styles.btnLightText}>{t('ui.shell.auction')}</Text>
                </Pressable>
              </>
            )}

            {state.phase === 'rent_decision' && state.pendingRent && (
              <>
                <Pressable
                  style={[styles.btnCrimson, { backgroundColor: theme.crimson }]}
                  onPress={() => send({ type: 'RESOLVE_RENT', choice: 'pay' })}
                >
                  <Text style={styles.btnLightText}>{t('ui.shell.payRent', { amount: toFa(state.pendingRent.amount) })}</Text>
                </Pressable>
                {state.pendingRent.canUseGorz && (
                  <Pressable
                    style={[styles.btnGold, { backgroundColor: theme.goldBright }]}
                    onPress={() => send({ type: 'RESOLVE_RENT', choice: 'gorz' })}
                  >
                    <Text style={[styles.btnGoldText, { color: theme.ctaText }]}>{t('ui.shell.gorzHalf')}</Text>
                  </Pressable>
                )}
                {state.pendingRent.ownerOnTile && (
                  <Pressable
                    style={[styles.btnTeal, { backgroundColor: theme.accent }]}
                    onPress={() => send({ type: 'RESOLVE_RENT', choice: 'duel_rent' })}
                  >
                    <Text style={[styles.btnGoldText, { color: theme.ctaText }]}>{t('ui.shell.duelWaiver')}</Text>
                  </Pressable>
                )}
              </>
            )}

            {state.phase === 'post_action' && (
              <Pressable
                style={[styles.btnTeal, { backgroundColor: theme.accent }]}
                onPress={() => send({ type: 'END_TURN' })}
              >
                <Text style={[styles.btnGoldText, { color: theme.ctaText }]}>
                  {state.rolledDoublesThisTurn ? t('ui.shell.rollAgain') : t('ui.shell.endTurn')}
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </View>

      {/* Haft Khan Bar */}
      <View style={styles.khanRow}>
        {[1, 2, 3, 4, 5, 6, 7].map((step) => (
          <View
            key={step}
            style={[
              styles.khanCell,
              { backgroundColor: theme.scrimStrong },
              (step === 4 || step === 7) && { borderColor: theme.goldBright }
            ]}
          >
            <Text style={[styles.khanNum, { color: theme.goldBright }]}>{toFa(step)}</Text>
            <View style={styles.khanTokens}>
              {state.players
                .filter((p) => !p.bankrupt && p.haftKhan === step)
                .map((p) => (
                  <Text key={p.id} style={styles.khanSym}>
                    {TOKENS.find((t) => t.id === p.tokenId)?.symbol}
                  </Text>
                ))}
            </View>
          </View>
        ))}
      </View>

      {/* Compact Event Feed */}
      <ScrollView
        style={[styles.logBox, { backgroundColor: theme.scrimStrong, borderColor: theme.cardBorder }]}
        contentContainerStyle={{ gap: 3 }}
      >
        {state.logs.slice(0, 12).map((l) => (
          <Text key={l.id} style={[styles.logLine, { color: theme.textLight }]}>
            {l.text}
          </Text>
        ))}
      </ScrollView>
    </View>
  );

  return (
    <ScrollView
      style={[styles.page, { backgroundColor: theme.obsidian }, webBgGrad]}
      contentContainerStyle={styles.pageContent}
    >
      {/* Floating Tazhib Pill Navigation Bar (Theme Switcher + View Switcher) */}
      <View
        style={[
          styles.navbar,
          { backgroundColor: theme.lapisPanel, borderColor: theme.cardBorder },
          webCardShadow
        ]}
      >
        {/* Crest Diamond */}
        <View style={[styles.navCrest, { backgroundColor: theme.lapisDeep, borderColor: theme.goldBright }]}>
          <View style={[styles.navCrestDiamond, { backgroundColor: theme.accent }]} />
        </View>

        {/* Brand */}
        <View style={styles.brandGroup}>
          <View style={[styles.brandRing, { borderColor: theme.goldBright, backgroundColor: theme.accentFaint }]}>
            <Text style={{ fontSize: 16 }}>☀️</Text>
          </View>
          <View>
            <Text style={[styles.navBrandTitle, { color: theme.goldBright }]}>{t('ui.shell.brandPlain')}</Text>
            <Text style={[styles.navBrandSub, { color: theme.textMuted }]}>{td(theme.nameKey)}</Text>
          </View>
        </View>

        {/* View Tabs */}
        <View style={styles.navTabs}>
          <Pressable
            onPress={() => setActiveView('dashboard')}
            style={[
              styles.navTab,
              activeView === 'dashboard' && {
                backgroundColor: theme.accentFaint,
                borderColor: theme.goldBright
              }
            ]}
          >
            <Text
              style={[
                styles.navTabText,
                { color: activeView === 'dashboard' ? theme.goldBright : theme.textMuted }
              ]}
            >
              {t('ui.shell.navDashboard')}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveView('board')}
            style={[
              styles.navTab,
              activeView === 'board' && {
                backgroundColor: theme.accentFaint,
                borderColor: theme.goldBright
              }
            ]}
          >
            <Text
              style={[
                styles.navTabText,
                { color: activeView === 'board' ? theme.goldBright : theme.textMuted }
              ]}
            >
              {t('ui.shell.navBoard')}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setShowEncyclopedia(true)}
            style={styles.navTab}
          >
            <Text style={[styles.navTabText, { color: theme.textMuted }]}>{t('ui.shell.navGuide')}</Text>
          </Pressable>
        </View>

        {/* Live Theme Switcher (Lapis <-> Atashkadeh) */}
        <View style={[styles.themeSwitchWrap, { borderColor: theme.cardBorder, backgroundColor: theme.lapisCard }]}>
          <Pressable
            onPress={() => toggleTheme('lapis')}
            style={[
              styles.themeBtn,
              themeId === 'lapis' && { backgroundColor: 'rgba(27,228,212,0.22)', borderColor: '#1BE4D4' }
            ]}
          >
            <View style={[styles.themeDot, { backgroundColor: '#1BE4D4' }]} />
            <Text style={[styles.themeBtnText, { color: themeId === 'lapis' ? '#FFF' : '#94A3B8' }]}>
              {t('ui.shell.themeLapis')}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => toggleTheme('atash')}
            style={[
              styles.themeBtn,
              themeId === 'atash' && { backgroundColor: 'rgba(255,86,56,0.25)', borderColor: '#FF5638' }
            ]}
          >
            <View style={[styles.themeDot, { backgroundColor: '#FF5638' }]} />
            <Text style={[styles.themeBtnText, { color: themeId === 'atash' ? '#FFF' : '#94A3B8' }]}>
              {t('ui.shell.themeAtash')}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* VIEW 1 & 2: Command Dashboard (Lapis & Atashkadeh) */}
      {activeView === 'dashboard' ? (
        <TazhibDashboard
          state={state}
          theme={theme}
          assetUrls={assetUrls}
          onEnterBoard={() => setActiveView('board')}
          onStartNewMatch={handleNewMatch}
          onOpenEncyclopedia={() => setShowEncyclopedia(true)}
        />
      ) : (
        /* VIEW 3: Battlefield Board Screen */
        <View style={{ gap: 10 }}>
          {showSpotlight && <FirstTurnSpotlight onDismiss={() => setShowSpotlight(false)} />}

          <ContextualCoachBanner
            state={state}
            enabled={coachEnabled}
            onToggle={() => setCoachEnabled((v) => !v)}
            onOpenEncyclopedia={() => setShowEncyclopedia(true)}
          />

          <View style={[styles.mainGrid, isWide ? styles.mainGridRow : styles.mainGridCol]}>
            {/* Board Stage */}
            <View style={styles.boardCol}>
              <GameBoard
                state={state}
                boardSize={boardSize}
                selectedTileId={selectedTileId}
                assetUrls={assetUrls}
                theme={theme}
                onSelectTile={setSelectedTileId}
                centerContent={centerNode}
              />
            </View>

            {/* Tazhib Bento Sidebar */}
            <View style={[styles.sidebar, isWide && { width: 355 }]}>
              {/* Active Hero Mini-Card */}
              <View
                style={[
                  styles.panel,
                  { backgroundColor: theme.lapisPanel, borderColor: theme.cardBorder },
                  webCardShadow
                ]}
              >
                <View style={styles.heroMiniRow}>
                  <View style={[styles.heroMiniRing, { borderColor: theme.goldBright }]}>
                    {heroPortrait ? (
                      <Image source={{ uri: heroPortrait }} style={styles.heroMiniImg} resizeMode="cover" />
                    ) : (
                      <Text style={{ fontSize: 24 }}>{humanToken.symbol}</Text>
                    )}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.heroMiniTag, { color: theme.accent }]}>{t('ui.shell.yourHero')}</Text>
                    <Text style={[styles.heroMiniName, { color: theme.goldBright }]}>{humanPlayer.name}</Text>
                    <Text style={[styles.heroMiniGold, { color: theme.textLight }]}>
                      {t('ui.shell.heroGoldMeta', { gold: toFa(humanPlayer.money), farrah: toFa(humanPlayer.farrahBadges) })}
                    </Text>
                  </View>
                </View>

                <View style={styles.toolbar}>
                  <Pressable
                    style={[styles.btnGold, { backgroundColor: theme.goldBright }]}
                    onPress={handleNewMatch}
                  >
                    <Text style={[styles.btnGoldText, { color: theme.ctaText }]}>{t('ui.shell.newMatch')}</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.btnTeal, { backgroundColor: theme.accent }]}
                    onPress={() => setShowManageModal(true)}
                  >
                    <Text style={[styles.btnGoldText, { color: theme.ctaText }]}>{t('ui.shell.manageProps')}</Text>
                  </Pressable>
                </View>
              </View>

              {/* Players List */}
              <View
                style={[
                  styles.panel,
                  { backgroundColor: theme.lapisPanel, borderColor: theme.cardBorder },
                  webCardShadow
                ]}
              >
                <Text style={[styles.panelTitle, { color: theme.goldBright, borderBottomColor: theme.goldDim }]}>
                  {t('ui.shell.playersTitle')}
                </Text>
                <View style={{ gap: 6 }}>
                  {state.players.map((p) => {
                    const tok = TOKENS.find((t) => t.id === p.tokenId) || TOKENS[0];
                    const tokArt = assetUrls[TOKEN_ASSET_KEYS[p.tokenId]];
                    const isAct = p.id === player.id;
                    return (
                      <View
                        key={p.id}
                        style={[
                          styles.playerRow,
                          isAct && { backgroundColor: theme.accentFaint, borderColor: theme.accent },
                          p.bankrupt && { opacity: 0.45 }
                        ]}
                      >
                        <View style={styles.playerHead}>
                          <View style={styles.playerIdRow}>
                            {tokArt ? (
                              <Image source={{ uri: tokArt }} style={[styles.playerTokImg, { borderColor: theme.goldBright }]} resizeMode="cover" />
                            ) : (
                              <Text>{tok.symbol}</Text>
                            )}
                            <Text style={[styles.playerName, { color: theme.textLight }]}>
                              {p.name.replace(t('ui.shell.aiSuffix'), '')}
                            </Text>
                          </View>
                          <Text style={[styles.playerMoney, { color: theme.goldBright }]}>
                            {t('ui.shell.moneyUnit', { amount: toFa(p.money) })}
                          </Text>
                        </View>
                        <Text style={[styles.playerSub, { color: theme.textMuted }]}>
                          {t(p.farrahRerollReady ? 'ui.shell.playerSubReady' : 'ui.shell.playerSubSpent', {
                            farrah: toFa(p.farrahBadges),
                            khan: toFa(p.haftKhan)
                          })}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* Persian Arch Territory Deed Inspector */}
              <View
                style={[
                  styles.panel,
                  { backgroundColor: theme.lapisPanel, borderColor: theme.cardBorder },
                  webCardShadow
                ]}
              >
                <Text style={[styles.panelTitle, { color: theme.goldBright, borderBottomColor: theme.goldDim }]}>
                  {t('ui.shell.deedTitle', { name: selectedTile.name })}
                </Text>

                {selectedTileArt && (
                  <View style={[styles.archFrame, { borderColor: theme.goldBright }]}>
                    <Image source={{ uri: selectedTileArt }} style={styles.archImg} resizeMode="cover" />
                    <View style={styles.archScrim} />
                    <View style={styles.archCaption}>
                      {selectedGroup && (
                        <Text style={[styles.archGroup, { color: theme.accent }]}>{selectedGroup.name}</Text>
                      )}
                      <Text style={[styles.archTitle, { color: theme.goldBright }]}>{selectedTile.name}</Text>
                    </View>
                  </View>
                )}

                <Text style={[styles.loreText, { color: theme.textLight }]}>{selectedTile.lore}</Text>
                {selectedTile.price && (
                  <View style={styles.deedStatsRow}>
                    <View style={[styles.deedStatBox, { borderColor: theme.cardBorder }]}>
                      <Text style={styles.deedStatLabel}>{t('ui.shell.deedPrice')}</Text>
                      <Text style={[styles.deedStatVal, { color: theme.goldBright }]}>
                        {t('ui.shell.moneyUnit', { amount: toFa(selectedTile.price) })}
                      </Text>
                    </View>
                    <View style={[styles.deedStatBox, { borderColor: theme.cardBorderStrong, backgroundColor: theme.accentFaint }]}>
                      <Text style={[styles.deedStatLabel, { color: theme.accent }]}>{t('ui.shell.deedBuildMortgage')}</Text>
                      <Text style={[styles.deedStatVal, { color: '#FFFFFF' }]}>
                        {t('ui.shell.moneyUnit', { amount: toFa(selectedTile.buildCost || selectedTile.mortgage || 0) })}
                      </Text>
                    </View>
                  </View>
                )}
                {selectedProp && (
                  <Text style={[styles.deedMeta, { color: theme.goldBright }]}>
                    {t('ui.shell.deedOwner', {
                      owner: selectedProp.ownerId
                        ? state.players.find((p) => p.id === selectedProp.ownerId)?.name ?? t('ui.shell.deedFree')
                        : t('ui.shell.deedFree')
                    })}
                  </Text>
                )}
                <Text style={[styles.apiHint, { color: theme.textMuted }]}>
                  {t('ui.shell.apiHint', { url: apiBaseUrl })}
                </Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* Card Modal */}
      <Modal visible={state.phase === 'card_drawn' && !!state.pendingCard && !player.isAI} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: theme.lapisDeep, borderColor: theme.goldBright }]}>
            {state.pendingCard && (
              <>
                {assetUrls[state.pendingCard.deckType === 'chance' ? 'card_back_chance' : 'card_back_chest'] && (
                  <Image
                    source={{
                      uri: assetUrls[
                        state.pendingCard.deckType === 'chance' ? 'card_back_chance' : 'card_back_chest'
                      ]
                    }}
                    style={[styles.cardArt, { borderColor: theme.goldBright }]}
                    resizeMode="cover"
                  />
                )}
                <Text style={[styles.modalTitle, { color: theme.goldBright }]}>{state.pendingCard.card.title}</Text>
                <Text style={[styles.modalBody, { color: theme.textLight }]}>{state.pendingCard.card.text}</Text>
                <View style={styles.btnWrap}>
                  {state.pendingCard.canSwap && (
                    <Pressable style={[styles.btnOutline, { borderColor: theme.goldDim }]} onPress={() => send({ type: 'SIMURGH_SWAP_CARD' })}>
                      <Text style={styles.btnLightText}>{t('ui.shell.swapSimurgh')}</Text>
                    </Pressable>
                  )}
                  <Pressable style={[styles.btnGold, { backgroundColor: theme.goldBright }]} onPress={() => send({ type: 'RESOLVE_CARD' })}>
                    <Text style={[styles.btnGoldText, { color: theme.ctaText }]}>{t('ui.shell.resolveCard')}</Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Heroic Duel Offer Modal */}
      <Modal visible={state.phase === 'duel_offer' && !!state.pendingDuel && !player.isAI} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: theme.lapisDeep, borderColor: theme.goldBright }]}>
            <Text style={[styles.modalTitle, { color: theme.goldBright }]}>{t('ui.shell.duelOfferTitle')}</Text>
            <Text style={[styles.modalBody, { color: theme.textLight }]}>
              {t('ui.shell.duelOfferBody')}
            </Text>
            <View style={styles.btnWrap}>
              {state.pendingDuel?.opponentIds.map((oppId) => {
                const opp = state.players.find((p) => p.id === oppId)!;
                return (
                  <Pressable
                    key={oppId}
                    style={[styles.btnCrimson, { backgroundColor: theme.crimson }]}
                    onPress={() => send({ type: 'OFFER_DUEL_DECISION', accept: true, opponentId: oppId })}
                  >
                    <Text style={styles.btnLightText}>{t('ui.shell.duelWith', { name: opp.name })}</Text>
                  </Pressable>
                );
              })}
              <Pressable style={[styles.btnOutline, { borderColor: theme.goldDim }]} onPress={() => send({ type: 'OFFER_DUEL_DECISION', accept: false })}>
                <Text style={styles.btnLightText}>{t('ui.shell.duelDecline')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Heroic Duel Active Resolution Modal */}
      <Modal visible={state.phase === 'duel_resolve' && !!state.activeDuel} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: theme.lapisDeep, borderColor: theme.goldBright }]}>
            {state.activeDuel && (() => {
              const d = state.activeDuel;
              const c = state.players.find((p) => p.id === d.challengerId)!;
              const o = state.players.find((p) => p.id === d.opponentId)!;
              return (
                <>
                  <Text style={[styles.modalTitle, { color: theme.goldBright }]}>{t('ui.shell.duelResolveTitle')}</Text>
                  <Text style={[styles.modalBody, { color: theme.textLight }]}>
                    {t('ui.shell.duelVersus', {
                      cName: c.name,
                      cRoll: toFa(d.challengerRoll),
                      oName: o.name,
                      oRoll: toFa(d.opponentRoll)
                    })}
                  </Text>
                  <View style={styles.btnWrap}>
                    {!c.isAI && c.farrahRerollReady && !d.challengerRerolled && (
                      <Pressable
                        style={[styles.btnOutline, { borderColor: theme.goldDim }]}
                        onPress={() => send({ type: 'DUEL_FARRAH_REROLL', playerId: c.id })}
                      >
                        <Text style={styles.btnLightText}>{t('ui.shell.duelReroll', { name: c.name })}</Text>
                      </Pressable>
                    )}
                    {!o.isAI && o.farrahRerollReady && !d.opponentRerolled && (
                      <Pressable
                        style={[styles.btnOutline, { borderColor: theme.goldDim }]}
                        onPress={() => send({ type: 'DUEL_FARRAH_REROLL', playerId: o.id })}
                      >
                        <Text style={styles.btnLightText}>{t('ui.shell.duelReroll', { name: o.name })}</Text>
                      </Pressable>
                    )}
                    <Pressable style={[styles.btnGold, { backgroundColor: theme.goldBright }]} onPress={() => send({ type: 'FINALIZE_DUEL' })}>
                      <Text style={[styles.btnGoldText, { color: theme.ctaText }]}>{t('ui.shell.duelFinalize')}</Text>
                    </Pressable>
                  </View>
                </>
              );
            })()}
          </View>
        </View>
      </Modal>

      {/* Auction Modal */}
      <Modal visible={state.phase === 'auction' && !!state.auction} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: theme.lapisDeep, borderColor: theme.goldBright }]}>
            {state.auction && (() => {
              const auc = state.auction;
              const bidder = state.players.find((p) => p.id === auc.eligibleIds[auc.turnCursor])!;
              const minNext = auc.highestBid === 0 ? 10 : auc.highestBid + 10;
              return (
                <>
                  <Text style={[styles.modalTitle, { color: theme.goldBright }]}>{t('ui.shell.auctionTitle', { name: TILES[auc.tileId].name })}</Text>
                  <Text style={[styles.modalBody, { color: theme.textLight }]}>
                    {t('ui.shell.auctionMeta', {
                      bid: toFa(auc.highestBid),
                      bidder: bidder.name,
                      money: toFa(bidder.money)
                    })}
                  </Text>
                  {!bidder.isAI && (
                    <View style={styles.btnWrap}>
                      <Pressable
                        style={[styles.btnGold, { backgroundColor: theme.goldBright }]}
                        onPress={() => send({ type: 'PLACE_BID', playerId: bidder.id, amount: minNext })}
                      >
                        <Text style={[styles.btnGoldText, { color: theme.ctaText }]}>{t('ui.shell.auctionBid', { amount: toFa(minNext) })}</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.btnCrimson, { backgroundColor: theme.crimson }]}
                        onPress={() => send({ type: 'PASS_BID', playerId: bidder.id })}
                      >
                        <Text style={styles.btnLightText}>{t('ui.shell.auctionPass')}</Text>
                      </Pressable>
                    </View>
                  )}
                </>
              );
            })()}
          </View>
        </View>
      </Modal>

      {/* Property Management Modal */}
      <Modal visible={showManageModal} transparent animationType="fade" onRequestClose={() => setShowManageModal(false)}>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: theme.lapisDeep, borderColor: theme.goldBright }]}>
            <Text style={[styles.modalTitle, { color: theme.goldBright }]}>{t('ui.shell.manageTitle', { name: player.name })}</Text>
            <ScrollView style={{ maxHeight: 340, width: '100%' }} contentContainerStyle={{ gap: 8 }}>
              {TILES.filter((tile) => state.properties[tile.id]?.ownerId === player.id).map((tile) => {
                const prop = state.properties[tile.id];
                const check = canBuildOnTile(state, player.id, tile.id);
                return (
                  <View key={tile.id} style={styles.manageRow}>
                    <Text style={[styles.playerName, { color: theme.textLight }]}>
                      {t('ui.shell.manageRow', {
                        name: tile.name,
                        level: toFa(prop.level),
                        mortgaged: prop.mortgaged ? t('ui.shell.mortgagedTag') : ''
                      })}
                    </Text>
                    <View style={styles.btnWrap}>
                      {tile.type === 'property' && (
                        <Pressable
                          style={[styles.btnGold, { backgroundColor: theme.goldBright }, !check.ok && { opacity: 0.4 }]}
                          disabled={!check.ok}
                          onPress={() => send({ type: 'BUILD', tileId: tile.id })}
                        >
                          <Text style={[styles.btnGoldText, { color: theme.ctaText }]}>
                            {t('ui.shell.buildBtn', { cost: toFa(check.cost || tile.buildCost || 0) })}
                          </Text>
                        </Pressable>
                      )}
                      <Pressable style={[styles.btnOutline, { borderColor: theme.goldDim }]} onPress={() => send({ type: 'TOGGLE_MORTGAGE', tileId: tile.id })}>
                        <Text style={styles.btnLightText}>{prop.mortgaged ? t('ui.shell.unmortgage') : t('ui.shell.mortgage')}</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
            <Pressable style={[styles.btnOutline, { borderColor: theme.goldDim }]} onPress={() => setShowManageModal(false)}>
              <Text style={styles.btnLightText}>{t('ui.shell.close')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Full Encyclopedia */}
      <EncyclopediaModal
        visible={showEncyclopedia}
        onClose={() => setShowEncyclopedia(false)}
        assetUrls={assetUrls}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  page: { flex: 1 },
  pageContent: { padding: 14, gap: 16, maxWidth: 1400, alignSelf: 'center', width: '100%' },
  navbar: {
    borderRadius: 99,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 10,
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    position: 'relative',
    marginTop: 6
  },
  navCrest: {
    position: 'absolute',
    top: -9,
    left: '50%',
    marginLeft: -28,
    width: 56,
    height: 16,
    borderRadius: 10,
    borderWidth: 1.4,
    alignItems: 'center',
    justifyContent: 'center'
  },
  navCrestDiamond: {
    width: 8,
    height: 8,
    transform: [{ rotate: '45deg' }]
  },
  brandGroup: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  brandRing: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center'
  },
  navBrandTitle: { fontSize: 16, fontWeight: '900' },
  navBrandSub: { fontSize: 10, fontWeight: '600' },
  navTabs: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  navTab: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'transparent'
  },
  navTabText: { fontSize: 12, fontWeight: '800' },
  themeSwitchWrap: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
    borderRadius: 99,
    borderWidth: 1,
    padding: 3
  },
  themeBtn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'transparent'
  },
  themeDot: { width: 8, height: 8, borderRadius: 4 },
  themeBtnText: { fontSize: 11, fontWeight: '800' },
  mainGrid: { gap: 16, alignItems: 'flex-start' },
  mainGridRow: { flexDirection: 'row-reverse' },
  mainGridCol: { flexDirection: 'column', alignItems: 'center' },
  boardCol: { alignItems: 'center' },
  sidebar: { width: '100%', gap: 12 },
  toolbar: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  panel: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    gap: 9
  },
  panelTitle: {
    fontSize: 13.5,
    fontWeight: '900',
    textAlign: 'right',
    borderBottomWidth: 1,
    paddingBottom: 6
  },
  heroMiniRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10 },
  heroMiniRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0A1224'
  },
  heroMiniImg: { width: '100%', height: '100%' },
  heroMiniTag: { fontSize: 10, fontWeight: '800', textAlign: 'right' },
  heroMiniName: { fontSize: 14.5, fontWeight: '900', textAlign: 'right' },
  heroMiniGold: { fontSize: 11.5, fontWeight: '700', textAlign: 'right' },
  playerRow: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 3
  },
  playerHead: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  playerIdRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6 },
  playerTokImg: { width: 22, height: 22, borderRadius: 11, borderWidth: 1 },
  playerName: { fontWeight: '800', fontSize: 12, textAlign: 'right' },
  playerMoney: { fontWeight: '900', fontSize: 12 },
  playerSub: { fontSize: 10.5, textAlign: 'right' },
  archFrame: {
    height: 150,
    borderTopLeftRadius: 68,
    borderTopRightRadius: 68,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    overflow: 'hidden',
    borderWidth: 2,
    position: 'relative',
    justifyContent: 'flex-end'
  },
  archImg: { ...StyleSheet.absoluteFillObject },
  archScrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(4,8,20,0.42)' },
  archCaption: { padding: 10, zIndex: 2 },
  archGroup: { fontSize: 10, fontWeight: '800', textAlign: 'right' },
  archTitle: { fontSize: 16, fontWeight: '900', textAlign: 'right' },
  loreText: { fontSize: 11.5, lineHeight: 19, textAlign: 'right', opacity: 0.92 },
  deedStatsRow: { flexDirection: 'row-reverse', gap: 8 },
  deedStatBox: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    padding: 8,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.03)'
  },
  deedStatLabel: { color: '#94A3B8', fontSize: 10, fontWeight: '700' },
  deedStatVal: { fontSize: 13.5, fontWeight: '900', marginTop: 2 },
  deedMeta: { fontSize: 11.5, fontWeight: '700', textAlign: 'right' },
  apiHint: { fontSize: 9.5, textAlign: 'left', marginTop: 2 },
  centerInner: { flex: 1, justifyContent: 'space-between', gap: 6 },
  centerTop: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  brandTitle: { fontSize: 16, fontWeight: '900' },
  cycleChip: {
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 3
  },
  cycleText: { fontSize: 10.5, fontWeight: '800' },
  turnCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 9,
    alignItems: 'center',
    gap: 6
  },
  turnTitle: { fontSize: 13, fontWeight: '900' },
  diceRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  dieBox: {
    width: 38,
    height: 38,
    borderRadius: 9,
    borderWidth: 1.8,
    justifyContent: 'center',
    alignItems: 'center'
  },
  dieText: { color: '#FFF6DC', fontSize: 18, fontWeight: '900' },
  sumText: { fontSize: 12, fontWeight: '800' },
  btnWrap: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  btnGold: { borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7 },
  btnGoldText: { fontSize: 11.5, fontWeight: '900' },
  btnTeal: { borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7 },
  btnCrimson: { borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7 },
  btnOutline: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 11,
    paddingVertical: 7
  },
  btnLightText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  khanRow: { flexDirection: 'row-reverse', gap: 3 },
  khanCell: {
    flex: 1,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    paddingVertical: 3,
    alignItems: 'center'
  },
  khanNum: { fontSize: 10, fontWeight: '800' },
  khanTokens: { flexDirection: 'row', gap: 1 },
  khanSym: { fontSize: 9 },
  logBox: {
    flex: 1,
    maxHeight: 105,
    borderRadius: 10,
    borderWidth: 1,
    padding: 6
  },
  logLine: { fontSize: 10.5, textAlign: 'right' },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(5,11,20,0.86)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  modalCard: {
    width: '100%',
    maxWidth: 460,
    borderWidth: 2,
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    gap: 12
  },
  modalTitle: { fontSize: 16.5, fontWeight: '900', textAlign: 'center' },
  modalBody: { fontSize: 13, textAlign: 'center', lineHeight: 22 },
  cardArt: { width: 115, height: 170, borderRadius: 12, borderWidth: 1.5 },
  manageRow: {
    backgroundColor: 'rgba(0,0,0,0.32)',
    borderRadius: 10,
    padding: 10,
    gap: 6
  }
});
