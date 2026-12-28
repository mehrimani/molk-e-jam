import React, { useEffect, useState } from 'react';
import type {
  AchievementsResponse,
  ChestOverviewDto,
  DailyQuestsResponse,
  GameState,
  HeroCatalogEntry,
  PlayerIntent,
  PlayerProfile,
  WalletSnapshot
} from '@molk/contracts';
import { TILES } from '@molk/game-data';
import { canBuildOnTile, createGame, currentPlayer, dispatchIntent, stepAI } from '@molk/engine';
import { syncRemoteAssetPack, type AssetPackProgress } from '@molk/assets';
import { getTheme, toFa, type ThemeId } from '@molk/theme';
import { EncyclopediaModal } from '@molk/ui';
import { DashboardView } from './components/DashboardView';
import { BoardView } from './components/BoardView';
import { StarterHeroOnboardingModal } from './components/StarterHeroOnboardingModal';
import { AccountUpgradeModal } from './components/AccountUpgradeModal';
import { AchievementsModal } from './components/AchievementsModal';
import { BellSvg, BrandShamsehSvg, NavCrestSvg } from './components/TazhibSvgs';
import { ensureGuestSession, fetchHeroes } from './services/authClient';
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
  const [showAchievements, setShowAchievements] = useState(false);
  const [chests, setChests] = useState<ChestOverviewDto | null>(null);
  const [heroCatalog, setHeroCatalog] = useState<HeroCatalogEntry[]>([]);
  const [showAccountUpgrade, setShowAccountUpgrade] = useState(false);

  const theme = getTheme(themeId);

  const changeTheme = (next: ThemeId) => {
    setThemeId(next);
    try {
      window.localStorage.setItem('molk_theme', next);
    } catch {
      // ignore storage errors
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

  // Auto-login guest session & load 10-hero catalog + live wallet
  useEffect(() => {
    let active = true;
    ensureGuestSession().then((loadedProfile) => {
      if (!active || !loadedProfile) return;
      setProfile(loadedProfile);
      fetchWallet()
        .then((loadedWallet) => {
          if (active) setWallet(loadedWallet);
        })
        .catch(() => {
          // Offline fallback keeps zero/profile balances
        });
      fetchDailyQuests()
        .then((loadedQuests) => {
          if (active) setDailyQuests(loadedQuests);
        })
        .catch(() => {});
      fetchAchievements()
        .then((loadedAchievements) => {
          if (active) setAchievements(loadedAchievements);
        })
        .catch(() => {});
      fetchChests()
        .then((loadedChests) => {
          if (active) setChests(loadedChests);
        })
        .catch(() => {
          // Offline fallback keeps placeholder timer
        });
    });
    fetchHeroes()
      .then((heroes) => {
        if (active) setHeroCatalog(heroes);
      })
      .catch(() => {
        // Offline fallback uses local TOKENS in StarterHeroOnboardingModal
      });
    return () => {
      active = false;
    };
  }, []);

  const sendIntent = (intent: PlayerIntent) => {
    if (dispatchIntent(state, intent)) {
      setSelectedTileId(currentPlayer(state).position);
      setTick((t) => t + 1);
    }
  };

  const handleNewMatch = () => {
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

  // Offline AI loop on board view
  useEffect(() => {
    if (!assetsReady || view !== 'board' || state.phase === 'game_over') return;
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
            <button type="button" onClick={() => setView('dashboard')} className="nav-tab">
              گنجینه
            </button>
            <button type="button" onClick={() => setView('dashboard')} className="nav-tab">
              هفت‌خوان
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
              className="bell-btn hide-mobile"
              onClick={() => setShowEncyclopedia(true)}
              aria-label="راهنما"
            >
              <BellSvg />
              <span className="bell-dot" />
            </button>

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
            onClaimQuest={handleClaimQuest}
            onRerollQuest={handleRerollQuest}
            onOpenAchievements={() => setShowAchievements(true)}
            chests={chests}
            onChestsUpdated={setChests}
            onWalletUpdated={setWallet}
            onEnterBoard={() => setView('board')}
            onSelectHeroKey={setNavAvatarKey}
          />
        ) : (
          <BoardView
            state={state}
            selectedTileId={selectedTileId}
            assetUrls={assetUrls}
            onSelectTile={setSelectedTileId}
            onSendIntent={sendIntent}
            onNewMatch={handleNewMatch}
            onOpenManage={() => setShowManage(true)}
          />
        )}
      </main>

      {/* Card Drawn Modal */}
      {state.phase === 'card_drawn' && state.pendingCard && !active.isAI && (
        <div className="modal-backdrop">
          <div className="tazhib-card modal-panel">
            <NavCrestSvg width={100} height={18} />
            {assetUrls[state.pendingCard.deckType === 'chance' ? 'card_back_chance' : 'card_back_chest'] && (
              <img
                src={assetUrls[state.pendingCard.deckType === 'chance' ? 'card_back_chance' : 'card_back_chest']}
                alt="کارت"
                style={{ width: 120, height: 180, objectFit: 'cover', borderRadius: 14, border: '2px solid var(--gold)', marginBottom: 12 }}
              />
            )}
            <h3 className="gold-text">{state.pendingCard.card.title}</h3>
            <p>{state.pendingCard.card.text}</p>
            <div className="flex-center" style={{ flexWrap: 'wrap' }}>
              {state.pendingCard.canSwap && (
                <button
                  type="button"
                  className="btn-ghost-gold"
                  style={{ padding: '10px 16px', borderRadius: 999, fontSize: 12 }}
                  onClick={() => sendIntent({ type: 'SIMURGH_SWAP_CARD' })}
                >
                  🪶 تعویض با پَرِ سیمرغ
                </button>
              )}
              <button
                type="button"
                className="cta-luminous"
                style={{ padding: '10px 22px', borderRadius: 999, fontSize: 12 }}
                onClick={() => sendIntent({ type: 'RESOLVE_CARD' })}
              >
                اجرای حکم کارت
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Duel Offer Modal */}
      {state.phase === 'duel_offer' && state.pendingDuel && !active.isAI && (
        <div className="modal-backdrop">
          <div className="tazhib-card modal-panel">
            <h3 className="gold-text">⚔️ اعلام رَزمِ پهلوانی!</h3>
            <p>
              با رقیب هم‌خانه شده‌اید! شرط نبرد: ۵۰ زرِ کیانی + ۱ پله صعود در هفت‌خوان.
            </p>
            <div className="flex-center" style={{ flexWrap: 'wrap' }}>
              {state.pendingDuel.opponentIds.map((oppId) => {
                const opp = state.players.find((p) => p.id === oppId)!;
                return (
                  <button
                    type="button"
                    key={oppId}
                    className="btn-crimson"
                    style={{ padding: '10px 18px', borderRadius: 999, fontSize: 12 }}
                    onClick={() => sendIntent({ type: 'OFFER_DUEL_DECISION', accept: true, opponentId: oppId })}
                  >
                    ⚔️ رَزم با {opp.name}
                  </button>
                );
              })}
              <button
                type="button"
                className="btn-ghost-gold"
                style={{ padding: '10px 16px', borderRadius: 999, fontSize: 12 }}
                onClick={() => sendIntent({ type: 'OFFER_DUEL_DECISION', accept: false })}
              >
                عبور مسالمت‌آمیز
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Duel Resolve Modal */}
      {state.phase === 'duel_resolve' && state.activeDuel && (
        <div className="modal-backdrop">
          <div className="tazhib-card modal-panel">
            {(() => {
              const d = state.activeDuel!;
              const c = state.players.find((p) => p.id === d.challengerId)!;
              const o = state.players.find((p) => p.id === d.opponentId)!;
              return (
                <>
                  <h3 className="gold-text">⚔️ میدان رَزمِ پهلوانی</h3>
                  <p>
                    {c.name}: تاس {toFa(d.challengerRoll)} — در برابر — {o.name}: تاس {toFa(d.opponentRoll)}
                  </p>
                  <div className="flex-center" style={{ flexWrap: 'wrap' }}>
                    {!c.isAI && c.farrahRerollReady && !d.challengerRerolled && (
                      <button
                        type="button"
                        className="btn-ghost-gold"
                        style={{ padding: '9px 14px', borderRadius: 999, fontSize: 12 }}
                        onClick={() => sendIntent({ type: 'DUEL_FARRAH_REROLL', playerId: c.id })}
                      >
                        ✨ بازپرتاب فَرّه ({c.name})
                      </button>
                    )}
                    {!o.isAI && o.farrahRerollReady && !d.opponentRerolled && (
                      <button
                        type="button"
                        className="btn-ghost-gold"
                        style={{ padding: '9px 14px', borderRadius: 999, fontSize: 12 }}
                        onClick={() => sendIntent({ type: 'DUEL_FARRAH_REROLL', playerId: o.id })}
                      >
                        ✨ بازپرتاب فَرّه ({o.name})
                      </button>
                    )}
                    <button
                      type="button"
                      className="cta-luminous"
                      style={{ padding: '10px 22px', borderRadius: 999, fontSize: 12 }}
                      onClick={() => sendIntent({ type: 'FINALIZE_DUEL' })}
                    >
                      ثبت نتیجهٔ رَزم
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Auction Modal */}
      {state.phase === 'auction' && state.auction && (
        <div className="modal-backdrop">
          <div className="tazhib-card modal-panel">
            {(() => {
              const auc = state.auction!;
              const bidder = state.players.find((p) => p.id === auc.eligibleIds[auc.turnCursor])!;
              const minNext = auc.highestBid === 0 ? 10 : auc.highestBid + 10;
              return (
                <>
                  <h3 className="gold-text">🔨 مزایده: {TILES[auc.tileId].name}</h3>
                  <p>
                    بالاترین پیشنهاد: {toFa(auc.highestBid)} زر | نوبت: {bidder.name} ({toFa(bidder.money)} زر)
                  </p>
                  {!bidder.isAI && (
                    <div className="flex-center">
                      <button
                        type="button"
                        className="cta-luminous"
                        style={{ padding: '10px 20px', borderRadius: 999, fontSize: 12 }}
                        onClick={() => sendIntent({ type: 'PLACE_BID', playerId: bidder.id, amount: minNext })}
                      >
                        پیشنهاد {toFa(minNext)} زر
                      </button>
                      <button
                        type="button"
                        className="btn-crimson"
                        style={{ padding: '10px 18px', borderRadius: 999, fontSize: 12 }}
                        onClick={() => sendIntent({ type: 'PASS_BID', playerId: bidder.id })}
                      >
                        انصراف
                      </button>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}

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
        onCompleted={(updated) => setProfile(updated)}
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
    </div>
  );
};
