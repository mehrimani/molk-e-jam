import React, { useEffect, useRef, useState } from 'react';
import type { HubConnection } from '@microsoft/signalr';
import type {
  AchievementsResponse,
  AchievementsSummaryDto,
  ActiveLiveEventResponse,
  CampaignOverview,
  ChestOverviewDto,
  DailyQuestsResponse,
  FriendDto,
  FriendsOverviewResponseDto,
  GameState,
  HeroCatalogEntry,
  HeroStatsResponseDto,
  LeaderboardEntryDto,
  LeagueStatusDto,
  MarketOverviewDto,
  NotificationDto,
  PlayerIntent,
  PlayerProfile,
  RajazBroadcastEvent,
  RajazCatalogResponse,
  RajazKind,
  RankedQueueStatusDto,
  SeasonOverviewDto,
  SeasonTrack,
  TreasuryOverviewDto,
  TreasurySummaryDto,
  UpdateLoadoutRequest,
  WalletSnapshot,
  WeeklyFarrahAnalyticsDto
} from '@molk/contracts';
import { RAJAZ_EMOJIS, RAJAZ_VERSES, TILES } from '@molk/game-data';
import { canBuildOnTile, createGame, currentPlayer, dispatchIntent, stepAI } from '@molk/engine';
import { syncRemoteAssetPack, type AssetPackProgress } from '@molk/assets';
import { getTheme, toFa, type ThemeId } from '@molk/theme';
import { EncyclopediaModal } from '@molk/ui';
import { DashboardView } from './components/DashboardView';
import { BoardView } from './components/BoardView';
import { StarterHeroOnboardingModal } from './components/StarterHeroOnboardingModal';
import { AccountUpgradeModal } from './components/AccountUpgradeModal';
import { AchievementsModal } from './components/AchievementsModal';
import { TreasuryModal } from './components/TreasuryModal';
import { ChaharsooModal } from './components/ChaharsooModal';
import { SeasonPassModal } from './components/SeasonPassModal';
import { RajazBrowserModal } from './components/RajazBrowserModal';
import type { ActiveRajazToast } from './components/RajazMatchPanel';
import { FriendsDrawer } from './components/FriendsDrawer';
import { BellSvg, BrandShamsehSvg, NavCrestSvg } from './components/TazhibSvgs';
import { ensureGuestSession, fetchHeroes, fetchProfile } from './services/authClient';
import { fetchDashboardSnapshot } from './services/dashboardClient';
import { fetchMarket } from './services/marketClient';
import { fetchTreasury, resolveThemeVariant, updateTreasuryLoadout } from './services/treasuryClient';
import { fetchWallet } from './services/walletClient';
import {
  claimAchievement,
  claimDailyQuest,
  fetchAchievements,
  fetchDailyQuests,
  pinAchievements,
  rerollDailyQuest
} from './services/questsAchievementsClient';
import { fetchChests } from './services/chestClient';
import { fetchLeaderboard, fetchMyLeague } from './services/leagueClient';
import { fetchHeroStats, fetchWeeklyFarrah } from './services/telemetryClient';
import {
  bindPresenceQueueEvents,
  createAuthenticatedPresenceHubConnection,
  ensurePresenceConnected,
  joinQuickMatchQueue,
  joinRankedSoloQueue,
  leaveQuickMatchQueue,
  leaveRankedSoloQueue,
  sendMatchInvite
} from './services/presenceHubClient';
import { fetchCampaignOverview, normalizeServerGameState, startCampaignChapter } from './services/campaignClient';
import { claimLiveEventMilestone, fetchActiveLiveEvent, playLiveEvent } from './services/liveEventClient';
import { claimSeasonTier, fetchCurrentSeason, unlockRoyalPass } from './services/seasonClient';
import {
  bindMatchLifecycleEvents,
  createAuthenticatedGameHubConnection,
  joinRoomAsSpectator,
  leaveRoomSpectator,
  sendRajaz as sendRajazOverHub
} from './services/gameHubClient';
import { fetchRajazCatalog, updatePinnedRajaz } from './services/rajazClient';
import {
  acceptFriendRequest,
  fetchFriends,
  fetchNotifications,
  markAllNotificationsRead,
  requestFriendByTag
} from './services/socialClient';

type ViewMode = 'dashboard' | 'board';

function makeDefaultMatch(): GameState {
  return createGame({
    mode: 'advanced',
    players: [
      { id: 'p1', name: 'رستمِ دستان (شما)', tokenId: 'rakhsh', isAI: false },
      { id: 'p2', name: 'تهمینه (هوش مصنوعی)', tokenId: 'bazuband', isAI: true, aiDifficulty: 'normal' },
      { id: 'p3', name: 'کیخسرو (هوش مصنوعی)', tokenId: 'jam', isAI: true, aiDifficulty: 'master' },
      { id: 'p4', name: 'سیاوش (هوش مصنوعی)', tokenId: 'siavash', isAI: true, aiDifficulty: 'normal' }
    ]
  });
}

function readStoredTheme(): ThemeId {
  try {
    const saved = window.localStorage.getItem('molk_theme');
    if (saved === 'lapis' || saved === 'atash') return saved;
  } catch {
    // ignore storage errors
  }
  return 'lapis';
}

export const App: React.FC = () => {
  const [themeId, setThemeId] = useState<ThemeId>(readStoredTheme);
  const [view, setView] = useState<ViewMode>('dashboard');
  const [navAvatarKey, setNavAvatarKey] = useState<string>('hero_rostam');

  const [assetsReady, setAssetsReady] = useState(false);
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<AssetPackProgress>({
    loaded: 0,
    total: 1,
    percent: 0,
    currentFile: 'manifest.json',
    offlineFallback: false
  });

  const [state, setState] = useState<GameState>(() => makeDefaultMatch());
  const [, setTick] = useState(0);
  const [selectedTileId, setSelectedTileId] = useState<number>(39);
  const [showManage, setShowManage] = useState(false);
  const [showEncyclopedia, setShowEncyclopedia] = useState(false);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [wallet, setWallet] = useState<WalletSnapshot | null>(null);
  const [dailyQuests, setDailyQuests] = useState<DailyQuestsResponse | null>(null);
  const [achievements, setAchievements] = useState<AchievementsResponse | null>(null);
  const [achievementsSummary, setAchievementsSummary] = useState<AchievementsSummaryDto | null>(null);
  const [showAchievements, setShowAchievements] = useState(false);
  const [treasury, setTreasury] = useState<TreasuryOverviewDto | null>(null);
  const [treasurySummary, setTreasurySummary] = useState<TreasurySummaryDto | null>(null);
  const [showTreasury, setShowTreasury] = useState(false);
  const [market, setMarket] = useState<MarketOverviewDto | null>(null);
  const [showMarket, setShowMarket] = useState(false);
  const [season, setSeason] = useState<SeasonOverviewDto | null>(null);
  const [showSeasonPass, setShowSeasonPass] = useState(false);
  const [chests, setChests] = useState<ChestOverviewDto | null>(null);
  const [heroStats, setHeroStats] = useState<HeroStatsResponseDto | null>(null);
  const [weeklyFarrah, setWeeklyFarrah] = useState<WeeklyFarrahAnalyticsDto | null>(null);
  const [guestHeroNotice, setGuestHeroNotice] = useState<string | null>(null);
  const [league, setLeague] = useState<LeagueStatusDto | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntryDto[]>([]);
  const [queueStatus, setQueueStatus] = useState<RankedQueueStatusDto | null>(null);
  const [quickMatchStatus, setQuickMatchStatus] = useState<RankedQueueStatusDto | null>(null);
  const [queueBusy, setQueueBusy] = useState(false);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [matchedRoomCode, setMatchedRoomCode] = useState<string | null>(null);
  const presenceHubRef = useRef<HubConnection | null>(null);
  const [campaign, setCampaign] = useState<CampaignOverview | null>(null);
  const [campaignLaunching, setCampaignLaunching] = useState(false);
  const [campaignError, setCampaignError] = useState<string | null>(null);
  const [liveEvent, setLiveEvent] = useState<ActiveLiveEventResponse | null>(null);
  const [liveEventLaunching, setLiveEventLaunching] = useState(false);
  const [liveEventError, setLiveEventError] = useState<string | null>(null);
  const [onlineRoomCode, setOnlineRoomCode] = useState<string | null>(null);
  const [isSpectator, setIsSpectator] = useState(false);
  const [spectatorRoomCode, setSpectatorRoomCode] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationDto[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [friendsOverview, setFriendsOverview] = useState<FriendsOverviewResponseDto | null>(null);
  const [showFriendsDrawer, setShowFriendsDrawer] = useState(false);
  const hubRef = useRef<HubConnection | null>(null);
  const [heroCatalog, setHeroCatalog] = useState<HeroCatalogEntry[]>([]);
  const [showAccountUpgrade, setShowAccountUpgrade] = useState(false);
  const [rajazCatalog, setRajazCatalog] = useState<RajazCatalogResponse | null>(null);
  const [showRajazBrowser, setShowRajazBrowser] = useState(false);
  const [rajazToasts, setRajazToasts] = useState<ActiveRajazToast[]>([]);
  const [rajazCooldownUntilMs, setRajazCooldownUntilMs] = useState<number>(0);
  const [rajazCooldownRemainingMs, setRajazCooldownRemainingMs] = useState<number>(0);
  const [rajazError, setRajazError] = useState<string | null>(null);

  const theme = getTheme(themeId);

  const changeTheme = (next: ThemeId) => {
    setThemeId(next);
    try {
      window.localStorage.setItem('molk_theme', next);
    } catch {
      // ignore storage errors
    }
    const targetCosmeticId = next === 'atash' ? 'theme_atash' : 'theme_lapis';
    if (treasury?.ownedCosmeticIds.includes(targetCosmeticId)) {
      updateTreasuryLoadout({ equippedThemeId: targetCosmeticId })
        .then((updated) => setTreasury(updated))
        .catch(() => {});
    }
  };

  const handleUpdateTreasuryLoadout = async (req: UpdateLoadoutRequest) => {
    const updated = await updateTreasuryLoadout(req);
    setTreasury(updated);
    if (req.equippedThemeId) {
      const nextTheme = resolveThemeVariant(updated.loadout.equippedThemeId, updated);
      setThemeId(nextTheme);
      try {
        window.localStorage.setItem('molk_theme', nextTheme);
      } catch {
        // ignore storage errors
      }
    }
  };

  useEffect(() => {
    let active = true;
    syncRemoteAssetPack('/assets/pack', (p) => {
      if (active) setProgress(p);
    }).then((res) => {
      if (!active) return;
      setAssetUrls(res.urls);
      setTimeout(() => {
        if (active) setAssetsReady(true);
      }, 200);
    });
    return () => {
      active = false;
    };
  }, []);

  // Auto-login guest session & hydrate entire Command Hall from a single GET /api/dashboard call
  useEffect(() => {
    let active = true;
    ensureGuestSession().then((loadedProfile) => {
      if (!active || !loadedProfile) return;
      setProfile(loadedProfile);

      fetchDashboardSnapshot()
        .then((snapshot) => {
          if (!active) return;
          setProfile(snapshot.profile);
          setWallet(snapshot.wallet);
          if (snapshot.league) setLeague(snapshot.league);
          if (snapshot.leaderboardTop) setLeaderboard(snapshot.leaderboardTop);
          if (snapshot.season) setSeason(snapshot.season);
          if (snapshot.dailyQuests) setDailyQuests(snapshot.dailyQuests);
          if (snapshot.achievementsSummary) setAchievementsSummary(snapshot.achievementsSummary);
          setChests(snapshot.chests);
          setLiveEvent(snapshot.activeEvent);
          setCampaign(snapshot.campaign);
          if (snapshot.heroStats) setHeroStats(snapshot.heroStats);
          setWeeklyFarrah(snapshot.weeklyFarrah);
          if (snapshot.treasurySummary) {
            setTreasurySummary(snapshot.treasurySummary);
            const persistedTheme: ThemeId =
              snapshot.treasurySummary.equippedThemeVariant === 'atash' ? 'atash' : 'lapis';
            setThemeId(persistedTheme);
            try {
              window.localStorage.setItem('molk_theme', persistedTheme);
            } catch {
              // ignore storage errors
            }
          }
          setUnreadNotifications(snapshot.unreadNotificationCount);
        })
        .catch(() => {
          // Offline fallback keeps local defaults
        });

      if (!loadedProfile.startersLocked) {
        fetchHeroes()
          .then((heroes) => {
            if (active) setHeroCatalog(heroes);
          })
          .catch(() => {
            // Offline fallback uses local TOKENS in StarterHeroOnboardingModal
          });
      }

      const presenceConn = createAuthenticatedPresenceHubConnection();
      bindPresenceQueueEvents(presenceConn, {
        onQueueStatusUpdated: (status) => setQueueStatus(status),
        onMatchFound: (evt) => {
          setQueueStatus(null);
          setMatchedRoomCode(evt.roomCode);
          setView('board');
        },
        onNotificationReceived: (evt) => {
          setNotifications((prev) => [evt.notification, ...prev.filter((n) => n.id !== evt.notification.id)].slice(0, 50));
          setUnreadNotifications(evt.unreadCount);
          if (evt.notification.type === 'friend_request' || evt.notification.type === 'friend_accepted') {
            fetchFriends().then(setFriendsOverview).catch(() => {});
          }
        },
        onFriendPresenceChanged: (evt) => {
          setFriendsOverview((prev) =>
            prev
              ? {
                  ...prev,
                  friends: prev.friends.map((f) =>
                    f.userId === evt.userId
                      ? { ...f, presenceStatus: evt.status, activeRoomCode: evt.activeRoomCode }
                      : f
                  )
                }
              : prev
          );
        }
      });
      presenceHubRef.current = presenceConn;
      ensurePresenceConnected(presenceConn).catch(() => {});
    });
    return () => {
      active = false;
      presenceHubRef.current?.stop().catch(() => {});
    };
  }, []);

  const handleToggleQuickMatchQueue = async () => {
    setQueueBusy(true);
    setQueueError(null);
    try {
      let conn = presenceHubRef.current;
      if (!conn) {
        conn = createAuthenticatedPresenceHubConnection();
        bindPresenceQueueEvents(conn, {
          onQueueStatusUpdated: (status) => setQueueStatus(status),
          onQuickMatchQueueStatusUpdated: (status) => setQuickMatchStatus(status),
          onMatchFound: (evt) => {
            setQueueStatus(null);
            setQuickMatchStatus(null);
            setMatchedRoomCode(evt.roomCode);
            setView('board');
          }
        });
        presenceHubRef.current = conn;
      }

      if (quickMatchStatus?.inQueue) {
        const next = await leaveQuickMatchQueue(conn);
        setQuickMatchStatus(next);
      } else {
        setMatchedRoomCode(null);
        const preferredToken = profile?.unlockedHeroIds?.[0] ?? 'rakhsh';
        const next = await joinQuickMatchQueue(conn, preferredToken);
        setQuickMatchStatus(next);
      }
    } catch (err) {
      setQueueError(err instanceof Error ? err.message : 'خطا در اتصال به صف نبردِ سریع');
    } finally {
      setQueueBusy(false);
    }
  };

  const handleToggleRankedQueue = async () => {
    setQueueBusy(true);
    setQueueError(null);
    try {
      let conn = presenceHubRef.current;
      if (!conn) {
        conn = createAuthenticatedPresenceHubConnection();
        bindPresenceQueueEvents(conn, {
          onQueueStatusUpdated: (status) => setQueueStatus(status),
          onMatchFound: (evt) => {
            setQueueStatus(null);
            setMatchedRoomCode(evt.roomCode);
            setView('board');
          }
        });
        presenceHubRef.current = conn;
      }

      if (queueStatus?.inQueue) {
        const next = await leaveRankedSoloQueue(conn);
        setQueueStatus(next);
      } else {
        setMatchedRoomCode(null);
        const preferredToken = profile?.unlockedHeroIds?.[0] ?? 'rakhsh';
        const next = await joinRankedSoloQueue(conn, preferredToken);
        setQueueStatus(next);
      }
    } catch (err) {
      setQueueError(err instanceof Error ? err.message : 'خطا در اتصال به صف لیگِ شاهنشاهی');
    } finally {
      setQueueBusy(false);
    }
  };

  useEffect(() => {
    return () => {
      hubRef.current?.stop().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (rajazCooldownUntilMs <= Date.now()) {
      setRajazCooldownRemainingMs(0);
      return;
    }
    const id = window.setInterval(() => {
      const remaining = Math.max(0, rajazCooldownUntilMs - Date.now());
      setRajazCooldownRemainingMs(remaining);
      if (remaining === 0) {
        window.clearInterval(id);
      }
    }, 150);
    return () => window.clearInterval(id);
  }, [rajazCooldownUntilMs]);

  const enqueueRajazToast = (event: RajazBroadcastEvent) => {
    const toastId = `${event.itemId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setRajazToasts((prev) => [...prev.slice(-2), { toastId, event }]);
    window.setTimeout(() => {
      setRajazToasts((prev) => prev.filter((t) => t.toastId !== toastId));
    }, 4500);
  };

  const handleSavePinnedRajaz = async (verseIds: string[]) => {
    const res = await updatePinnedRajaz(verseIds);
    setRajazCatalog((prev) =>
      prev
        ? { ...prev, pinnedVerseIds: res.pinnedVerseIds }
        : { emojis: RAJAZ_EMOJIS, verses: RAJAZ_VERSES, pinnedVerseIds: res.pinnedVerseIds, maxPins: 3 }
    );
  };

  const handleSendRajaz = (kind: RajazKind, itemId: string) => {
    setRajazError(null);
    if (rajazCooldownUntilMs > Date.now()) return;

    if (onlineRoomCode && hubRef.current) {
      setRajazCooldownUntilMs(Date.now() + 2000);
      setRajazCooldownRemainingMs(2000);
      sendRajazOverHub(hubRef.current, onlineRoomCode, kind, itemId).catch((err) => {
        setRajazError(err instanceof Error ? err.message : 'ارسال رجزخوانی ناموفق بود.');
      });
      return;
    }

    // Local/offline preview broadcast
    const emojis = rajazCatalog?.emojis?.length ? rajazCatalog.emojis : RAJAZ_EMOJIS;
    const verses = rajazCatalog?.verses?.length ? rajazCatalog.verses : RAJAZ_VERSES;
    const sender = state.players.find((p) => !p.isAI) || state.players[0];

    if (kind === 'emoji') {
      const emoji = emojis.find((e) => e.id === itemId);
      if (!emoji) return;
      enqueueRajazToast({
        roomCode: 'LOCAL',
        senderPlayerId: sender.id,
        senderUserId: profile?.userId ?? 'local',
        senderName: sender.name,
        senderTokenId: sender.tokenId,
        kind: 'emoji',
        itemId: emoji.id,
        displayText: emoji.nameFa,
        symbol: emoji.symbol,
        heroFa: null,
        situation: emoji.situation,
        sentAtUtc: new Date().toISOString()
      });
    } else {
      const verse = verses.find((v) => v.id === itemId);
      if (!verse) return;
      enqueueRajazToast({
        roomCode: 'LOCAL',
        senderPlayerId: sender.id,
        senderUserId: profile?.userId ?? 'local',
        senderName: sender.name,
        senderTokenId: sender.tokenId,
        kind: 'verse',
        itemId: verse.id,
        displayText: verse.fullText,
        symbol: null,
        heroFa: verse.heroFa,
        situation: verse.situation,
        sentAtUtc: new Date().toISOString()
      });
    }
    setRajazCooldownUntilMs(Date.now() + 2000);
    setRajazCooldownRemainingMs(2000);
  };

  const sendIntent = (intent: PlayerIntent) => {
    if (isSpectator) return;
    if (onlineRoomCode && hubRef.current) {
      hubRef.current.invoke('SendIntent', onlineRoomCode, intent).catch(() => {});
      return;
    }
    if (dispatchIntent(state, intent)) {
      setSelectedTileId(currentPlayer(state).position);
      setTick((t) => t + 1);
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    try {
      await markAllNotificationsRead();
      setUnreadNotifications(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {
      // ignore
    }
  };

  const handleRequestFriend = async (playerTag: string) => {
    await requestFriendByTag(playerTag);
    const refreshed = await fetchFriends();
    setFriendsOverview(refreshed);
  };

  const handleAcceptFriend = async (friendshipId: string) => {
    await acceptFriendRequest(friendshipId);
    const refreshed = await fetchFriends();
    setFriendsOverview(refreshed);
  };

  const handleInviteFriend = async (friend: FriendDto) => {
    const roomToInvite = onlineRoomCode || matchedRoomCode;
    if (!roomToInvite) throw new Error('اتاق فعالی برای دعوت وجود ندارد.');
    let conn = presenceHubRef.current;
    if (!conn) {
      conn = createAuthenticatedPresenceHubConnection();
      presenceHubRef.current = conn;
    }
    await sendMatchInvite(conn, friend.userId, roomToInvite);
  };

  const handleSpectateRoom = async (roomCode: string) => {
    try {
      await hubRef.current?.stop().catch(() => {});
      const conn = createAuthenticatedGameHubConnection();
      conn.on('StateUpdated', (rawState: unknown) => {
        setState(normalizeServerGameState(rawState as Record<string, unknown>));
      });
      await conn.start();
      const res = await joinRoomAsSpectator(conn, roomCode);
      hubRef.current = conn;
      setOnlineRoomCode(null);
      setIsSpectator(true);
      setSpectatorRoomCode(res.roomCode);
      if (res.state) {
        setState(normalizeServerGameState(res.state as unknown as Record<string, unknown>));
      }
      setShowFriendsDrawer(false);
      setView('board');
    } catch {
      // ignore spectate error
    }
  };

  const handleLeaveSpectator = () => {
    if (spectatorRoomCode && hubRef.current) {
      leaveRoomSpectator(hubRef.current, spectatorRoomCode).catch(() => {});
    }
    hubRef.current?.stop().catch(() => {});
    hubRef.current = null;
    setIsSpectator(false);
    setSpectatorRoomCode(null);
    setView('dashboard');
  };

  const handleNewMatch = () => {
    hubRef.current?.stop().catch(() => {});
    hubRef.current = null;
    setOnlineRoomCode(null);
    setState(makeDefaultMatch());
    setSelectedTileId(39);
    setView('board');
  };

  const handleRerollQuest = async (questId: string) => {
    const updated = await rerollDailyQuest(questId);
    setDailyQuests(updated);
  };

  const handleClaimQuest = async (questId: string) => {
    const res = await claimDailyQuest(questId);
    if (res.wallet) setWallet(res.wallet);
    setProfile((prev) => (prev ? { ...prev, farrahXp: res.farrahXp, level: res.level } : prev));
    setDailyQuests((prev) =>
      prev
        ? {
            ...prev,
            quests: prev.quests.map((q) => (q.id === res.quest.id ? res.quest : q))
          }
        : prev
    );
    fetchCurrentSeason().then(setSeason).catch(() => {});
  };

  const handleClaimSeasonTier = async (tier: number, track: SeasonTrack) => {
    const res = await claimSeasonTier(tier, track);
    setSeason(res.season);
    if (res.wallet) setWallet(res.wallet);
    if (res.reward.type === 'cosmetic') {
      fetchTreasury().then(setTreasury).catch(() => {});
    }
  };

  const handleUnlockRoyalPass = async () => {
    const res = await unlockRoyalPass();
    setSeason(res.season);
    setWallet(res.wallet);
  };

  const handleClaimAchievement = async (achievementId: string) => {
    const res = await claimAchievement(achievementId);
    if (res.wallet) setWallet(res.wallet);
    setProfile((prev) => (prev ? { ...prev, farrahXp: res.farrahXp, level: res.level } : prev));
    setAchievements((prev) =>
      prev
        ? {
            ...prev,
            claimedCount: prev.claimedCount + (res.wasDuplicate ? 0 : 1),
            achievements: prev.achievements.map((a) => (a.id === res.achievement.id ? res.achievement : a))
          }
        : prev
    );
  };

  const handlePinAchievements = async (achievementIds: string[]) => {
    const res = await pinAchievements(achievementIds);
    setProfile((prev) => (prev ? { ...prev, pinnedAchievementIds: res.pinnedAchievementIds } : prev));
    setAchievements((prev) =>
      prev
        ? {
            ...prev,
            pinnedAchievementIds: res.pinnedAchievementIds,
            achievements: prev.achievements.map((a) => {
              const pinIdx = res.pinnedAchievementIds.indexOf(a.id);
              return { ...a, isPinned: pinIdx >= 0, pinOrder: pinIdx >= 0 ? pinIdx : null };
            })
          }
        : prev
    );
  };

  const handleStartCampaignChapter = async (chapter: number) => {
    setCampaignLaunching(true);
    setCampaignError(null);
    try {
      const preferredToken = profile?.starterHeroIds?.[0] ?? 'rakhsh';
      const started = await startCampaignChapter(chapter, preferredToken);

      hubRef.current?.stop().catch(() => {});
      const conn = createAuthenticatedGameHubConnection();
      conn.on('StateUpdated', (rawState: unknown) => {
        const normalized = normalizeServerGameState(rawState);
        setState(normalized);
        setSelectedTileId(currentPlayer(normalized).position);
      });
      bindMatchLifecycleEvents(conn, {
        onMatchSummaryReady: () => {
          fetchCampaignOverview().then(setCampaign).catch(() => {});
          fetchWallet().then(setWallet).catch(() => {});
          fetchProfile().then(setProfile).catch(() => {});
        },
        onRajazBroadcast: (evt) => {
          enqueueRajazToast(evt);
        }
      });

      await conn.start();
      await conn.invoke('JoinRoom', started.roomCode, profile?.displayName ?? 'پهلوان', preferredToken);

      hubRef.current = conn;
      setOnlineRoomCode(started.roomCode);
      setState(started.state);
      setSelectedTileId(currentPlayer(started.state).position);
      setView('board');
    } catch (err) {
      setCampaignError(err instanceof Error ? err.message : 'خطا در شروع کارزارِ هفت‌خوان');
    } finally {
      setCampaignLaunching(false);
    }
  };

  const handlePlayLiveEvent = async (eventId: string) => {
    setLiveEventLaunching(true);
    setLiveEventError(null);
    try {
      const preferredToken = profile?.starterHeroIds?.[0] ?? 'rakhsh';
      const started = await playLiveEvent(eventId, preferredToken);

      hubRef.current?.stop().catch(() => {});
      const conn = createAuthenticatedGameHubConnection();
      conn.on('StateUpdated', (rawState: unknown) => {
        const normalized = normalizeServerGameState(rawState);
        setState(normalized);
        setSelectedTileId(currentPlayer(normalized).position);
      });
      bindMatchLifecycleEvents(conn, {
        onMatchSummaryReady: () => {
          fetchActiveLiveEvent().then(setLiveEvent).catch(() => {});
          fetchWallet().then(setWallet).catch(() => {});
          fetchProfile().then(setProfile).catch(() => {});
        },
        onRajazBroadcast: (evt) => {
          enqueueRajazToast(evt);
        }
      });

      await conn.start();
      await conn.invoke('JoinRoom', started.roomCode, profile?.displayName ?? 'پهلوان', preferredToken);

      hubRef.current = conn;
      setOnlineRoomCode(started.roomCode);
      setState(started.state);
      setSelectedTileId(currentPlayer(started.state).position);
      setView('board');
    } catch (err) {
      setLiveEventError(err instanceof Error ? err.message : 'خطا در ورود به رَزم رویداد');
    } finally {
      setLiveEventLaunching(false);
    }
  };

  const handleClaimEventMilestone = async (eventId: string, milestoneIndex: number) => {
    setLiveEventError(null);
    try {
      const res = await claimLiveEventMilestone(eventId, milestoneIndex);
      if (res.wallet) setWallet(res.wallet);
      const refreshed = await fetchActiveLiveEvent();
      setLiveEvent(refreshed);
    } catch (err) {
      setLiveEventError(err instanceof Error ? err.message : 'خطا در دریافت جایزهٔ رویداد');
    }
  };

  // Offline AI loop on board view (disabled when in server-authoritative online/campaign room)
  useEffect(() => {
    if (onlineRoomCode || !assetsReady || view !== 'board' || state.phase === 'game_over') return;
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

  const active = currentPlayer(state);

  if (!assetsReady) {
    return (
      <div className={`theme-${themeId} stage-canvas flex-center`} style={{ padding: 24 }}>
        <div className="girih-backdrop" />
        <div className="tazhib-card modal-panel" style={{ maxWidth: 420 }}>
          {assetUrls.hero_rostam && (
            <img
              src={assetUrls.hero_rostam}
              alt="رستم"
              style={{
                width: 132,
                height: 170,
                objectFit: 'cover',
                borderRadius: 16,
                border: '2px solid var(--gold)',
                marginBottom: 12,
                boxShadow: '0 0 24px var(--gold-soft)'
              }}
            />
          )}
          <h3 className="gold-text">مُلکِ جَم: نبردِ فَرّه و گنج</h3>
          <p>در حال آماده‌سازی نگاره‌های شاهنامه‌ای...</p>
          <div className="bar-track" style={{ marginBottom: 10 }}>
            <div className="bar-fill-luminous" style={{ width: `${progress.percent}%` }} />
          </div>
          <div className="muted-sm" style={{ marginBottom: 14 }}>
            {toFa(progress.percent)}٪ ({toFa(progress.loaded)} از {toFa(progress.total)})
          </div>
          <button
            type="button"
            onClick={() => setAssetsReady(true)}
            className="cta-luminous"
            style={{ padding: '10px 22px', borderRadius: 999, fontSize: 12 }}
          >
            ورود فوری به بازی
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`theme-${themeId} stage-canvas`}>
      <div className="girih-backdrop" />

      <main className="app-main">
        {/* FLOATING PILL NAVBAR — Exact port from concept HTML */}
        <nav className="tazhib-card tazhib-pill floating-navbar">
          <NavCrestSvg />

          {/* Brand */}
          <div className="nav-brand">
            <div className="nav-brand-circle">
              <BrandShamsehSvg />
            </div>
            <span className="gold-text" style={{ fontSize: 18, fontWeight: 900 }}>
              مُلکِ جَم
            </span>
            <span className="nav-subtitle-pill hide-mobile">{theme.nameFa}</span>
          </div>

          {/* Nav Tabs */}
          <div className="nav-tabs">
            <button
              type="button"
              onClick={() => setView('dashboard')}
              className={`nav-tab ${view === 'dashboard' ? 'active' : ''}`}
            >
              تالار فرماندهی
            </button>
            <button
              type="button"
              onClick={() => setView('board')}
              className={`nav-tab ${view === 'board' ? 'active' : ''}`}
            >
              میدان نبرد
            </button>
            <button
              type="button"
              onClick={() => {
                setShowTreasury(true);
                if (!treasury) fetchTreasury().then(setTreasury).catch(() => {});
              }}
              className={`nav-tab ${showTreasury ? 'active' : ''}`}
            >
              گنجینه
            </button>
            <button
              type="button"
              onClick={() => {
                setShowMarket(true);
                fetchMarket().then(setMarket).catch(() => {});
              }}
              className={`nav-tab ${showMarket ? 'active' : ''}`}
            >
              چارسو
            </button>
            <button type="button" onClick={() => setView('dashboard')} className="nav-tab">
              هفت‌خوان
            </button>
            <button
              type="button"
              onClick={() => {
                setShowRajazBrowser(true);
                if (!rajazCatalog) fetchRajazCatalog().then(setRajazCatalog).catch(() => {});
              }}
              className="nav-tab"
            >
              رجزخوانی
            </button>
            <button type="button" onClick={() => setShowEncyclopedia(true)} className="nav-tab">
              آموزشگاه
            </button>
          </div>

          {/* Right Controls: Live Theme Switcher + Bell + Avatar */}
          <div className="nav-right">
            <div className="theme-switcher" role="group" aria-label="انتخاب تم">
              <button
                type="button"
                onClick={() => changeTheme('lapis')}
                className={`theme-chip ${themeId === 'lapis' ? 'active' : ''}`}
              >
                <span className="theme-dot" style={{ background: '#1be4d4', boxShadow: '0 0 8px #1be4d4' }} />
                لاجورد
              </button>
              <button
                type="button"
                onClick={() => changeTheme('atash')}
                className={`theme-chip ${themeId === 'atash' ? 'active' : ''}`}
              >
                <span className="theme-dot" style={{ background: '#ff5638', boxShadow: '0 0 8px #ff5638' }} />
                آتشکده
              </button>
            </div>

            <button
              type="button"
              className="btn-ghost-gold hide-mobile"
              onClick={() => {
                setShowFriendsDrawer(true);
                fetchFriends().then(setFriendsOverview).catch(() => {});
              }}
              style={{ padding: '6px 12px', borderRadius: 999, fontSize: 11 }}
            >
              دوستان {friendsOverview?.incomingRequests.length ? `(${toFa(friendsOverview.incomingRequests.length)})` : ''}
            </button>

            <div style={{ position: 'relative' }} className="hide-mobile">
              <button
                type="button"
                className="bell-btn"
                onClick={() => {
                  setShowNotifications((prev) => {
                    const next = !prev;
                    if (next) {
                      fetchNotifications()
                        .then((res) => {
                          setNotifications(res.notifications);
                          setUnreadNotifications(res.unreadCount);
                        })
                        .catch(() => {});
                    }
                    return next;
                  });
                }}
                aria-label="اعلان‌ها"
              >
                <BellSvg />
                {unreadNotifications > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: -4,
                      right: -4,
                      minWidth: 18,
                      height: 18,
                      borderRadius: 999,
                      background: '#ef4444',
                      color: '#fff',
                      fontSize: 10,
                      fontWeight: 800,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '0 4px'
                    }}
                  >
                    {toFa(unreadNotifications)}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div
                  className="tazhib-card"
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 10px)',
                    left: 0,
                    width: 320,
                    maxHeight: 380,
                    overflowY: 'auto',
                    padding: 14,
                    zIndex: 1100,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="gold-text" style={{ fontWeight: 800, fontSize: 13 }}>
                      اعلان‌ها ({toFa(unreadNotifications)})
                    </span>
                    {unreadNotifications > 0 && (
                      <button
                        type="button"
                        className="btn-ghost-gold"
                        onClick={handleMarkAllNotificationsRead}
                        style={{ padding: '3px 9px', borderRadius: 999, fontSize: 10 }}
                      >
                        خواندن همه
                      </button>
                    )}
                  </div>
                  {notifications.length === 0 ? (
                    <div className="muted-sm" style={{ fontSize: 12, textAlign: 'center', padding: '12px 0' }}>
                      اعلان جدیدی وجود ندارد.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 10,
                          background: n.isRead ? 'rgba(255,255,255,0.03)' : 'rgba(250,204,21,0.1)',
                          border: `1px solid ${n.isRead ? 'rgba(255,255,255,0.08)' : 'rgba(250,204,21,0.35)'}`
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: 12 }}>{n.title}</div>
                        <div className="muted-sm" style={{ fontSize: 11, marginTop: 2 }}>
                          {n.body}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              className="btn-ghost-gold hide-mobile"
              onClick={() => setShowAccountUpgrade(true)}
              style={{ padding: '6px 12px', borderRadius: 999, fontSize: 11 }}
            >
              {profile ? (profile.isGuest ? 'مهمان • اتصال اکانت' : 'حساب متصل ✓') : 'حساب کاربری'}
            </button>

            <div className="avatar-ring" onClick={() => setShowAccountUpgrade(true)} style={{ cursor: 'pointer' }}>
              {assetUrls[navAvatarKey] && <img src={assetUrls[navAvatarKey]} alt="پهلوان" />}
            </div>
          </div>
        </nav>

        {/* Active View */}
        {view === 'dashboard' ? (
          <DashboardView
            state={state}
            theme={theme}
            assetUrls={assetUrls}
            wallet={wallet}
            dailyQuests={dailyQuests}
            achievements={achievements}
            achievementsSummary={achievementsSummary}
            onClaimQuest={handleClaimQuest}
            onRerollQuest={handleRerollQuest}
            onOpenAchievements={() => {
              setShowAchievements(true);
              fetchAchievements().then(setAchievements).catch(() => {});
            }}
            chests={chests}
            onChestsUpdated={(overview) => {
              setChests(overview);
              fetchTreasury().then(setTreasury).catch(() => {});
            }}
            treasury={treasury}
            treasurySummary={treasurySummary}
            onOpenTreasury={() => {
              setShowTreasury(true);
              fetchTreasury().then(setTreasury).catch(() => {});
            }}
            season={season}
            onOpenSeasonPass={() => setShowSeasonPass(true)}
            onWalletUpdated={setWallet}
            league={league}
            leaderboard={leaderboard}
            currentUserId={profile?.userId ?? null}
            queueStatus={queueStatus}
            queueBusy={queueBusy}
            queueError={queueError}
            matchedRoomCode={matchedRoomCode}
            profile={profile}
            heroStats={heroStats}
            weeklyFarrah={weeklyFarrah}
            guestHeroNotice={guestHeroNotice}
            onDismissGuestHeroNotice={() => setGuestHeroNotice(null)}
            onToggleRankedQueue={handleToggleRankedQueue}
            quickMatchStatus={quickMatchStatus}
            onToggleQuickMatchQueue={handleToggleQuickMatchQueue}
            campaign={campaign}
            campaignLaunching={campaignLaunching}
            campaignError={campaignError}
            liveEvent={liveEvent}
            liveEventLaunching={liveEventLaunching}
            liveEventError={liveEventError}
            onEnterBoard={() => setView('board')}
            onStartCampaignChapter={handleStartCampaignChapter}
            onPlayLiveEvent={handlePlayLiveEvent}
            onClaimEventMilestone={handleClaimEventMilestone}
            onSelectHeroKey={setNavAvatarKey}
          />
        ) : (
          <BoardView
            state={state}
            selectedTileId={selectedTileId}
            assetUrls={assetUrls}
            rajazCatalog={rajazCatalog}
            rajazToasts={rajazToasts}
            rajazCooldownRemainingMs={rajazCooldownRemainingMs}
            rajazError={rajazError}
            onSendRajaz={handleSendRajaz}
            onOpenRajazBrowser={() => setShowRajazBrowser(true)}
            isSpectator={isSpectator}
            spectatorRoomCode={spectatorRoomCode}
            onLeaveSpectator={handleLeaveSpectator}
            onSelectTile={setSelectedTileId}
            onSendIntent={sendIntent}
            onNewMatch={handleNewMatch}
            onOpenManage={() => setShowManage(true)}
          />
        )}
      </main>

      {/* Property Management Modal */}
      {showManage && (
        <div className="modal-backdrop" onClick={() => setShowManage(false)}>
          <div className="tazhib-card modal-panel" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <h3 className="gold-text">🏰 مدیریت املاک و ساخت ({active.name})</h3>
            <div style={{ maxHeight: 320, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
              {TILES.filter((t) => state.properties[t.id]?.ownerId === active.id).map((t) => {
                const prop = state.properties[t.id];
                const check = canBuildOnTile(state, active.id, t.id);
                return (
                  <div
                    key={t.id}
                    className="flex-between"
                    style={{
                      padding: 10,
                      borderRadius: 12,
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(252,211,77,0.18)',
                      flexWrap: 'wrap'
                    }}
                  >
                    <span style={{ fontSize: 12, fontWeight: 700 }}>
                      {t.name} (سطح: {toFa(prop.level)}){prop.mortgaged ? ' [رهن]' : ''}
                    </span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {t.type === 'property' && (
                        <button
                          type="button"
                          disabled={!check.ok}
                          className="cta-luminous"
                          style={{ padding: '6px 12px', borderRadius: 999, fontSize: 11, opacity: check.ok ? 1 : 0.4 }}
                          onClick={() => sendIntent({ type: 'BUILD', tileId: t.id })}
                        >
                          ساخت ({toFa(check.cost || t.buildCost || 0)})
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-ghost-gold"
                        style={{ padding: '6px 12px', borderRadius: 999, fontSize: 11 }}
                        onClick={() => sendIntent({ type: 'TOGGLE_MORTGAGE', tileId: t.id })}
                      >
                        {prop.mortgaged ? 'فک رهن' : 'رهن'}
                      </button>
                    </div>
                  </div>
                );
              })}
              {TILES.filter((t) => state.properties[t.id]?.ownerId === active.id).length === 0 && (
                <p style={{ margin: 12 }}>هنوز سرزمینی در تملک این پهلوان نیست.</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowManage(false)}
              className="btn-ghost-gold"
              style={{ padding: '9px 22px', borderRadius: 999, fontSize: 12 }}
            >
              بستن
            </button>
          </div>
        </div>
      )}

      {/* Existing Encyclopedia Modal */}
      <EncyclopediaModal
        visible={showEncyclopedia}
        onClose={() => setShowEncyclopedia(false)}
        assetUrls={assetUrls}
      />

      {/* 10-Hero Preview & Permanent 4-Starter Selection Modal */}
      <StarterHeroOnboardingModal
        visible={Boolean(profile && !profile.startersLocked)}
        heroes={heroCatalog}
        assetUrls={assetUrls}
        onCompleted={(updated) => {
          setProfile(updated);
          fetchHeroStats()
            .then(setHeroStats)
            .catch(() => {});
          fetchMarket().then(setMarket).catch(() => {});
        }}
      />

      {/* Guest Account Upgrade Modal (OTP / Google / Apple) */}
      <AccountUpgradeModal
        visible={showAccountUpgrade}
        profile={profile}
        onClose={() => setShowAccountUpgrade(false)}
        onUpgraded={(updated) => {
          setProfile(updated);
          fetchWallet()
            .then(setWallet)
            .catch(() => {});
          fetchMarket()
            .then(setMarket)
            .catch(() => {});
        }}
      />

      {/* 140 Achievements Catalog & 3-Slot Profile Pinning Modal */}
      <AchievementsModal
        visible={showAchievements}
        data={achievements}
        assetUrls={assetUrls}
        onClose={() => setShowAchievements(false)}
        onClaim={handleClaimAchievement}
        onPinChange={handlePinAchievements}
      />

      {/* 80-Item Treasury (گنجینه) & Loadout Modal */}
      <TreasuryModal
        visible={showTreasury}
        data={treasury}
        assetUrls={assetUrls}
        onClose={() => setShowTreasury(false)}
        onUpdateLoadout={handleUpdateTreasuryLoadout}
      />

      {/* Chaharsoo-ye Karvan (چارسویِ کاروان) Market & IAP Modal */}
      <ChaharsooModal
        visible={showMarket}
        data={market}
        profile={profile}
        wallet={wallet}
        assetUrls={assetUrls}
        onClose={() => setShowMarket(false)}
        onRequestLinkAccount={() => setShowAccountUpgrade(true)}
        onPurchased={async () => {
          const [nextMarket, nextWallet, nextTreasury, nextProfile, nextSeason] = await Promise.all([
            fetchMarket().catch(() => null),
            fetchWallet().catch(() => null),
            fetchTreasury().catch(() => null),
            fetchProfile().catch(() => null),
            fetchCurrentSeason().catch(() => null)
          ]);
          if (nextMarket) setMarket(nextMarket);
          if (nextWallet) setWallet(nextWallet);
          if (nextTreasury) setTreasury(nextTreasury);
          if (nextProfile) setProfile(nextProfile);
          if (nextSeason) setSeason(nextSeason);
        }}
      />

      {/* 50-Tier Season Pass (گذرنامهٔ فصلی) Modal */}
      <SeasonPassModal
        visible={showSeasonPass}
        season={season}
        farrahGems={wallet?.farrahGems ?? 0}
        assetUrls={assetUrls}
        onClose={() => setShowSeasonPass(false)}
        onClaimTier={handleClaimSeasonTier}
        onUnlockRoyalPass={handleUnlockRoyalPass}
      />

      {/* Shahnameh Rajaz-Khani Browser & 3-Slot Verse Pinning Modal */}
      <RajazBrowserModal
        visible={showRajazBrowser}
        catalog={rajazCatalog}
        onClose={() => setShowRajazBrowser(false)}
        onSavePins={handleSavePinnedRajaz}
      />

      {/* Friends & Live Presence Drawer */}
      <FriendsDrawer
        open={showFriendsDrawer}
        friendsOverview={friendsOverview}
        activeRoomCode={onlineRoomCode || matchedRoomCode}
        onClose={() => setShowFriendsDrawer(false)}
        onRequestFriend={handleRequestFriend}
        onAcceptFriend={handleAcceptFriend}
        onInviteFriend={handleInviteFriend}
        onSpectateRoom={handleSpectateRoom}
      />
    </div>
  );
};
