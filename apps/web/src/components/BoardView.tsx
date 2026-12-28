import React, { useEffect, useMemo, useState } from 'react';
import type {
  GameState,
  LogEntry,
  PlayerIntent,
  PlayerState,
  RajazCatalogResponse,
  RajazKind,
  TurnTimerEvent
} from '@molk/contracts';
import { COLOR_GROUPS, TILES, TOKENS, type TileDef } from '@molk/game-data';
import { MAX_CYCLES, RAILROAD_TILES, canBuildOnTile, currentPlayer } from '@molk/engine';
import { HERO_ASSET_KEYS, TILE_ASSET_KEYS, TOKEN_ASSET_KEYS } from '@molk/assets';
import { toFa } from '@molk/theme';
import { getDiceBadgeDisplay, getFrameBadgeDisplay } from '../services/treasuryClient';
import { BoardModals } from './BoardModals';
import { RajazMatchPanel, type ActiveRajazToast } from './RajazMatchPanel';
import {
  computeTurnCountdown,
  filterBattleLogs,
  getDeedRentSchedule,
  getTileGridPos,
  type BattleLogFilter
} from './boardLayout';

interface BoardViewProps {
  state: GameState;
  selectedTileId: number;
  assetUrls: Record<string, string>;
  turnTimer?: TurnTimerEvent | null;
  rajazCatalog?: RajazCatalogResponse | null;
  rajazToasts?: ActiveRajazToast[];
  rajazCooldownRemainingMs?: number;
  rajazError?: string | null;
  onSendRajaz?: (kind: RajazKind, itemId: string) => void;
  onOpenRajazBrowser?: () => void;
  isSpectator?: boolean;
  spectatorRoomCode?: string | null;
  onLeaveSpectator?: () => void;
  onSelectTile: (id: number) => void;
  onSendIntent: (intent: PlayerIntent) => void;
  onReclaimControl?: () => void;
  onNewMatch: () => void;
  onOpenManage: () => void;
}

function getPlayerPresenceBadge(p: PlayerState): { label: string; dotColor: string; bg: string; color: string } {
  if (p.botTakeover) {
    return {
      label: 'بات جایگزین',
      dotColor: '#f59e0b',
      bg: 'rgba(245,158,11,0.18)',
      color: '#fcd34d'
    };
  }
  if (!p.connected && !p.isAI) {
    return {
      label: 'قطع اتصال',
      dotColor: '#ef4444',
      bg: 'rgba(239,68,68,0.18)',
      color: '#fca5a5'
    };
  }
  if (p.isAI) {
    return {
      label: 'هوش مصنوعی',
      dotColor: '#94a3b8',
      bg: 'rgba(148,163,184,0.14)',
      color: '#cbd5e1'
    };
  }
  return {
    label: 'آنلاین',
    dotColor: '#22c55e',
    bg: 'rgba(34,197,94,0.15)',
    color: '#86efac'
  };
}

function getLogDotColor(type: LogEntry['type']): string {
  switch (type) {
    case 'good':
      return '#22c55e';
    case 'warn':
      return '#f59e0b';
    case 'danger':
      return '#ef4444';
    case 'epic':
      return '#38bdf8';
    case 'victory':
      return '#facc15';
    default:
      return '#94a3b8';
  }
}

function tileEmoji(tile: TileDef): string {
  switch (tile.type) {
    case 'go':
      return '☀️';
    case 'jail':
      return '⛓️';
    case 'free':
      return '🛡️';
    case 'go_jail':
      return '🕳️';
    case 'chance':
      return '🕊️';
    case 'chest':
      return '📜';
    case 'tax':
      return '⚖️';
    case 'railroad':
      return '🐎';
    case 'utility':
      return tile.id === 12 ? '💧' : '🔥';
    default:
      return tile.isMazandaran ? '🌲' : '';
  }
}

export const BoardView: React.FC<BoardViewProps> = ({
  state,
  selectedTileId,
  assetUrls,
  turnTimer,
  rajazCatalog,
  rajazToasts = [],
  rajazCooldownRemainingMs = 0,
  rajazError,
  onSendRajaz,
  onOpenRajazBrowser,
  isSpectator = false,
  spectatorRoomCode = null,
  onLeaveSpectator,
  onSelectTile,
  onSendIntent,
  onReclaimControl,
  onNewMatch,
  onOpenManage
}) => {
  const [rolling, setRolling] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [localPhaseStartMs, setLocalPhaseStartMs] = useState(() => Date.now());
  const [showTradeModal, setShowTradeModal] = useState(false);
  const [logExpanded, setLogExpanded] = useState(true);
  const [logFilter, setLogFilter] = useState<BattleLogFilter>('all');
  const [mutedPlayerIds, setMutedPlayerIds] = useState<Record<string, boolean>>({});

  const toggleMutePlayer = (playerId: string) => {
    setMutedPlayerIds((prev) => ({ ...prev, [playerId]: !prev[playerId] }));
  };

  const active = currentPlayer(state);
  const human = state.players.find((p) => !p.isAI || p.botTakeover) || state.players[0];

  useEffect(() => {
    setLocalPhaseStartMs(Date.now());
  }, [active.id, state.phase, state.cycle, state.logCounter]);

  useEffect(() => {
    if (state.phase === 'game_over') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [state.phase]);

  const countdown = useMemo(
    () => computeTurnCountdown(state.phase, turnTimer, nowMs, localPhaseStartMs),
    [state.phase, turnTimer, nowMs, localPhaseStartMs]
  );

  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - countdown.ratio);
  const timerUrgent = countdown.remainingSeconds <= 8 && state.phase !== 'game_over';
  const humanTok = TOKENS.find((t) => t.id === human.tokenId) || TOKENS[0];
  const humanHeroImg = assetUrls[HERO_ASSET_KEYS[human.tokenId] || 'hero_rostam'];

  const selectedTile = TILES[selectedTileId] || TILES[39];
  const selectedProp = state.properties[selectedTile.id];
  const selectedGroup = selectedTile.group ? COLOR_GROUPS[selectedTile.group] : null;
  const selectedArt = assetUrls[TILE_ASSET_KEYS[selectedTile.id]] || assetUrls.tile_39_persepolis;
  const deedSchedule = useMemo(() => getDeedRentSchedule(selectedTile), [selectedTile]);
  const selectedBuildCheck = useMemo(
    () => canBuildOnTile(state, active.id, selectedTile.id),
    [state, active.id, selectedTile.id]
  );
  const canQuickActOnSelected =
    !active.isAI && (state.phase === 'pre_roll' || state.phase === 'post_action' || state.phase === 'debt');
  const selectedOwnedByActive = selectedProp?.ownerId === active.id;

  const canPeekDecks =
    !active.isAI &&
    state.phase === 'pre_roll' &&
    state.mode === 'advanced' &&
    active.tokenId === 'jam' &&
    active.powerReady;

  const filteredLogs = useMemo(() => filterBattleLogs(state.logs, logFilter), [state.logs, logFilter]);

  const triggerRoll = () => {
    setRolling(true);
    setTimeout(() => {
      onSendIntent({ type: 'START_ROLL' });
      setRolling(false);
    }, 320);
  };

  return (
    <>
      {isSpectator && (
        <div
          className="tazhib-card"
          style={{
            marginBottom: 14,
            padding: '10px 16px',
            borderRadius: 14,
            border: '1px solid rgba(56, 189, 248, 0.5)',
            background: 'rgba(14, 116, 144, 0.22)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 18 }}>👁️</span>
            <div>
              <div style={{ fontWeight: 800, fontSize: 13, color: '#7dd3fc' }}>
                حالت تماشاگر {spectatorRoomCode ? `• اتاق ${spectatorRoomCode}` : ''}
              </div>
              <div className="muted-sm" style={{ fontSize: 11 }}>
                پخش با تأخیر ۵ ثانیه‌ای • کارت‌های پنهان (جامِ جَم) برای حفظ عدالت مخفی هستند
              </div>
            </div>
          </div>
          {onLeaveSpectator && (
            <button
              type="button"
              className="btn-ghost-gold"
              onClick={onLeaveSpectator}
              style={{ padding: '6px 14px', borderRadius: 999, fontSize: 11 }}
            >
              خروج از تماشا
            </button>
          )}
        </div>
      )}
      <section className="board-layout">
        {/* RIGHT HUD COLUMN (3fr): ACTIVE HERO + PLAYERS + LIVE BATTLE LOG */}
        <div className="stack-16">
          <div className="tazhib-card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div className="relic-slot" style={{ width: 64, height: 64 }}>
                {humanHeroImg && <img src={humanHeroImg} alt={human.name} />}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 10, color: 'var(--accent-glow)', fontWeight: 700 }}>
                  {active.id === human.id ? 'نوبتِ حرکتِ شما' : `نوبت: ${active.name.replace(' (هوش مصنوعی)', '')}`}
                </div>
                <div
                  className="gold-text"
                  style={{
                    fontSize: 18,
                    fontWeight: 900,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  {human.name.replace(' (شما)', '')}
                </div>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#fde68a', marginTop: 2 }}>
                  {toFa(human.money)} زرِ کیانی
                </div>
              </div>
            </div>

            <div
              style={{
                marginTop: 14,
                paddingTop: 12,
                borderTop: '1px solid rgba(252,211,77,0.16)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10
              }}
            >
              <div className="flex-between" style={{ fontSize: 12 }}>
                <span style={{ color: '#cbd5e1' }}>نشان‌های فَرّهٔ ایزدی</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      style={{
                        width: 15,
                        height: 15,
                        borderRadius: '50%',
                        background: i < human.farrahBadges ? 'var(--accent-glow)' : 'rgba(255,255,255,0.1)',
                        border: i < human.farrahBadges ? 'none' : '1px solid rgba(255,255,255,0.25)',
                        boxShadow: i < human.farrahBadges ? '0 0 10px var(--accent-glow)' : 'none'
                      }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex-between" style={{ fontSize: 11.5 }}>
                <span style={{ color: '#cbd5e1' }}>توکنِ فَرّه (بازپرتاب)</span>
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: 999,
                    fontSize: 10.5,
                    fontWeight: 800,
                    background: human.farrahRerollReady ? 'rgba(34,197,94,0.18)' : 'rgba(148,163,184,0.15)',
                    color: human.farrahRerollReady ? '#86efac' : '#94a3b8'
                  }}
                >
                  {human.farrahRerollReady ? '✨ آماده' : 'مصرف شده'}
                </span>
              </div>

              <div>
                <div className="flex-between" style={{ fontSize: 11, marginBottom: 4 }}>
                  <span style={{ color: '#cbd5e1' }}>پیشرفت هفت‌خوان</span>
                  <span style={{ color: '#fcd34d', fontWeight: 700 }}>
                    خوان {toFa(Math.max(1, human.haftKhan))} از ۷
                  </span>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill-luminous"
                    style={{
                      width: `${Math.min(100, Math.max(14, (Math.max(1, human.haftKhan) / 7) * 100))}%`,
                      boxShadow: 'none'
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 4 }}>
                <button
                  type="button"
                  onClick={onOpenManage}
                  className="cta-luminous"
                  style={{ padding: '8px 10px', borderRadius: 12, fontSize: 11 }}
                >
                  🏰 املاک و ساخت
                </button>
                <button
                  type="button"
                  onClick={() => setShowTradeModal(true)}
                  className="btn-ghost-gold"
                  style={{ padding: '8px 10px', borderRadius: 12, fontSize: 11 }}
                >
                  ⚖️ معامله و پیمان
                </button>
              </div>

              <button
                type="button"
                onClick={onNewMatch}
                className="btn-ghost-gold"
                style={{ width: '100%', padding: '7px 12px', borderRadius: 12, fontSize: 11 }}
              >
                🔄 شروع دست جدید
              </button>

              {human.botTakeover && onReclaimControl && (
                <button
                  type="button"
                  onClick={onReclaimControl}
                  className="cta-luminous"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 12, fontSize: 11 }}
                >
                  🛡️ بازپس‌گیری کنترل از بات
                </button>
              )}
            </div>
          </div>

          {/* Opponents Bento Card */}
          <div className="tazhib-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="flex-between">
              <div className="gold-text" style={{ fontSize: 12.5, fontWeight: 900 }}>
                پهلوانان در میدان
              </div>
              <span className="muted-sm">{toFa(state.players.filter((p) => !p.bankrupt).length)} فعال</span>
            </div>
            {state.players.map((p) => {
              const tok = TOKENS.find((t) => t.id === p.tokenId) || TOKENS[0];
              const tokArt = assetUrls[TOKEN_ASSET_KEYS[p.tokenId]];
              const isAct = p.id === active.id;
              const tileHere = TILES[p.position]?.name || '';
              const presence = getPlayerPresenceBadge(p);
              const diceBadge = getDiceBadgeDisplay(p.cosmetics?.diceSkinId);
              const frameBadge = getFrameBadgeDisplay(p.cosmetics?.frameId);
              const hasPactWithHuman = state.pacts.some(
                (pact) =>
                  pact.roundsRemaining > 0 &&
                  ((pact.p1 === human.id && pact.p2 === p.id) || (pact.p1 === p.id && pact.p2 === human.id))
              );
              return (
                <div
                  key={p.id}
                  className="flex-between"
                  style={{
                    padding: '9px 10px',
                    borderRadius: 12,
                    background: isAct ? 'var(--accent-glow-faint)' : 'rgba(255,255,255,0.03)',
                    border: isAct ? '1px solid var(--accent-glow-soft)' : '1px solid rgba(255,255,255,0.06)',
                    opacity: p.bankrupt ? 0.45 : 1
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    {tokArt ? (
                      <img
                        src={tokArt}
                        alt={tok.name}
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: '50%',
                          objectFit: 'cover',
                          border: `2px solid ${frameBadge.color}`,
                          boxShadow: isAct ? `0 0 10px ${frameBadge.color}` : 'none',
                          flexShrink: 0
                        }}
                      />
                    ) : (
                      <span>{tok.symbol}</span>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0, flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: isAct ? 800 : 700,
                            color: isAct ? '#fff' : '#e2e8f0',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        >
                          {p.name.replace(' (هوش مصنوعی)', '')}
                        </span>
                        {hasPactWithHuman && (
                          <span title="درفشِ صلح و پیمان فعال" style={{ fontSize: 11 }}>
                            🤝
                          </span>
                        )}
                        <span
                          title={presence.label}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '1px 6px',
                            borderRadius: 999,
                            fontSize: 9.5,
                            fontWeight: 700,
                            background: presence.bg,
                            color: presence.color,
                            flexShrink: 0
                          }}
                        >
                          <span
                            style={{
                              width: 6,
                              height: 6,
                              borderRadius: '50%',
                              background: presence.dotColor
                            }}
                          />
                          {presence.label}
                        </span>
                        {p.cosmetics && (
                          <span
                            title={`پوستهٔ تاس: ${diceBadge.labelFa} • قاب: ${frameBadge.labelFa}`}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '1px 6px',
                              borderRadius: 999,
                              fontSize: 9,
                              fontWeight: 700,
                              background: 'rgba(255,255,255,0.06)',
                              border: `1px solid ${diceBadge.color}55`,
                              color: diceBadge.color,
                              flexShrink: 0
                            }}
                          >
                            🎲 {diceBadge.labelFa}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 10, color: isAct ? 'var(--accent-glow)' : '#94a3b8' }}>
                        خانه: {tileHere}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    {p.id !== human.id && (
                      <button
                        type="button"
                        onClick={() => toggleMutePlayer(p.id)}
                        title={mutedPlayerIds[p.id] ? 'رفع سکوت رجزخوانی' : 'سکوت رجزخوانی این حریف'}
                        aria-label={mutedPlayerIds[p.id] ? 'رفع سکوت' : 'سکوت'}
                        style={{
                          background: mutedPlayerIds[p.id] ? 'rgba(239,68,68,0.18)' : 'rgba(255,255,255,0.06)',
                          border: mutedPlayerIds[p.id]
                            ? '1px solid rgba(239,68,68,0.5)'
                            : '1px solid rgba(255,255,255,0.14)',
                          borderRadius: 999,
                          padding: '2px 6px',
                          fontSize: 11,
                          cursor: 'pointer',
                          color: mutedPlayerIds[p.id] ? '#fca5a5' : '#cbd5e1'
                        }}
                      >
                        {mutedPlayerIds[p.id] ? '🔇' : '🔊'}
                      </button>
                    )}
                    <span style={{ fontSize: 12, fontWeight: 900, color: '#fde68a' }}>
                      {toFa(p.money)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Collapsible Live Battle Log */}
          <div className="tazhib-card battle-log-panel">
            <button
              type="button"
              className="battle-log-header"
              onClick={() => setLogExpanded((v) => !v)}
              aria-expanded={logExpanded}
            >
              <span className="gold-text" style={{ fontSize: 12.5, fontWeight: 900 }}>
                📜 وقایع زندهٔ میدان ({toFa(state.logs.length)})
              </span>
              <span style={{ fontSize: 11, color: '#cbd5e1' }}>{logExpanded ? 'بستن ▲' : 'نمایش ▼'}</span>
            </button>

            {logExpanded && (
              <>
                <div className="battle-log-filters">
                  {(
                    [
                      ['all', 'همه'],
                      ['combat', 'نبرد'],
                      ['economy', 'اقتصاد'],
                      ['alerts', 'هشدار']
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={`battle-log-filter-chip ${logFilter === key ? 'active' : ''}`}
                      onClick={() => setLogFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="battle-log-list">
                  {filteredLogs.length === 0 ? (
                    <div className="muted-sm" style={{ textAlign: 'center', padding: '10px 0' }}>
                      رویدادی در این دسته ثبت نشده است.
                    </div>
                  ) : (
                    filteredLogs.slice(0, 40).map((entry) => (
                      <div key={entry.id} className="battle-log-entry">
                        <span
                          className="battle-log-dot"
                          style={{ background: getLogDotColor(entry.type) }}
                        />
                        <span className="battle-log-cycle">س{toFa(entry.cycle)}</span>
                        <span className="battle-log-text">{entry.text}</span>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* CENTER STAGE (6fr): ORNATE PERSIAN TAZHIB 40-TILE (11×11) GAME BOARD */}
        <div>
          <div className="board-outer">
            <svg className="crest-top" width="140" height="22" viewBox="0 0 160 26">
              <path d="M10,16 Q46,14 80,2 Q114,14 150,16" fill="#0b1326" stroke="#f4c85b" strokeWidth="1.8" />
              <polygon
                points="80,3 87,13 80,22 73,13"
                fill="var(--accent-glow)"
                stroke="#fff4cc"
                strokeWidth="1.2"
              />
            </svg>

            <div className="board-grid-11" role="grid" aria-label="تختهٔ رسمی ۴۰خانه‌ای مُلکِ جَم">
              {TILES.map((tile) => {
                const { row, col, isCorner } = getTileGridPos(tile.id);
                const prop = state.properties[tile.id];
                const groupInfo = tile.group ? COLOR_GROUPS[tile.group] : null;
                const owner = prop?.ownerId ? state.players.find((p) => p.id === prop.ownerId) : null;
                const ownerTok = owner ? TOKENS.find((t) => t.id === owner.tokenId) : null;
                const artUri = assetUrls[TILE_ASSET_KEYS[tile.id]];
                const playersHere = state.players.filter((p) => !p.bankrupt && p.position === tile.id);
                const isSelected = selectedTileId === tile.id;
                const level = prop?.level ?? 0;

                return (
                  <button
                    type="button"
                    key={tile.id}
                    onClick={() => onSelectTile(tile.id)}
                    className={`b-tile ${isSelected ? 'selected' : ''} ${isCorner ? 'b-tile-corner' : ''} ${prop?.mortgaged ? 'mortgaged' : ''}`}
                    style={{ gridRow: row, gridColumn: col }}
                    title={`${tile.name}${owner ? ` • مرزبان: ${owner.name}` : ''}`}
                  >
                    {artUri && <img src={artUri} alt="" className="b-tile-img" />}
                    <div className="b-tile-scrim" />

                    {tile.type === 'property' && groupInfo && (
                      <div className="b-tile-band" style={{ background: groupInfo.color }} />
                    )}

                    {/* Caravanserai (1-4) & Royal Fortress (5) markers */}
                    {level > 0 && (
                      <div
                        className="b-buildings"
                        title={level === 5 ? 'دژِ شاهی' : `${toFa(level)} کاروانسرا`}
                      >
                        {level === 5 ? (
                          <span className="b-fortress-badge">🏯</span>
                        ) : (
                          Array.from({ length: level }).map((_, idx) => (
                            <span key={idx} className="b-caravanserai-pip" />
                          ))
                        )}
                      </div>
                    )}

                    {/* Owner flag badge */}
                    {ownerTok && (
                      <div
                        className="b-owner-flag"
                        style={{ background: ownerTok.color }}
                        title={`مرزبان: ${owner?.name}`}
                      >
                        {ownerTok.symbol}
                      </div>
                    )}

                    {prop?.mortgaged && <span className="b-mortgaged-pill">رهن</span>}

                    <div className="b-tile-body">
                      <span className="b-tile-name">{tile.name}</span>
                      {!artUri && <span style={{ fontSize: 10 }}>{tileEmoji(tile)}</span>}
                      {(tile.price || tile.amount) && (
                        <span className="b-tile-price">{toFa(tile.price || tile.amount || 0)}</span>
                      )}
                    </div>

                    {ownerTok && <div className="b-owner-bar" style={{ background: ownerTok.color }} />}

                    {playersHere.length > 0 && (
                      <div className="b-tokens">
                        {playersHere.map((pl) => {
                          const tok = TOKENS.find((t) => t.id === pl.tokenId) || TOKENS[0];
                          const tokArt = assetUrls[TOKEN_ASSET_KEYS[pl.tokenId]];
                          return (
                            <div
                              key={pl.id}
                              className={`b-tok-chip ${pl.id === active.id ? 'active-tok' : ''}`}
                              style={{ background: tok.color }}
                            >
                              {tokArt ? <img src={tokArt} alt={tok.name} /> : tok.symbol}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </button>
                );
              })}

              {/* CENTER SANCTUARY */}
              <div className="board-center-cell">
                {assetUrls.board_center && (
                  <img
                    src={assetUrls.board_center}
                    alt="نبرد رستم و دیو سپید"
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                )}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'linear-gradient(to top, rgba(0,0,0,0.92), rgba(0,0,0,0.48), rgba(0,0,0,0.58))'
                  }}
                />

                <div
                  style={{
                    position: 'relative',
                    zIndex: 2,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: 12,
                    textAlign: 'center',
                    gap: 8
                  }}
                >
                  <div
                    className="flex-center"
                    style={{
                      padding: '4px 14px',
                      borderRadius: 999,
                      background: 'rgba(0,0,0,0.65)',
                      border: '1px solid rgba(252,211,77,0.45)',
                      backdropFilter: 'blur(8px)'
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: 'var(--accent-glow)',
                        boxShadow: '0 0 8px var(--accent-glow)'
                      }}
                    />
                    <span className="gold-text" style={{ fontSize: 12, fontWeight: 900 }}>
                      سپهر {toFa(Math.min(state.cycle, MAX_CYCLES))} از {toFa(MAX_CYCLES)} • حریمِ جامِ جَم
                    </span>
                  </div>

                  {/* Live 3D Dice, Preserved #4 Turn Countdown Ring & Action Buttons */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 9 }}>
                    <div className="flex-center" style={{ gap: 12 }}>
                      <div className={`die-3d ${rolling ? 'die-rolling' : ''}`}>{toFa(state.lastDice[0])}</div>
                      <div className={`die-3d ${rolling ? 'die-rolling' : ''}`}>{toFa(state.lastDice[1])}</div>

                      {state.phase !== 'game_over' && (
                        <div
                          aria-label={countdown.isSubDecision ? 'شمارشگر تصمیم فرعی' : 'شمارشگر نوبت اصلی'}
                          title={countdown.isSubDecision ? 'تصمیم فرعی (۱۵ ثانیه)' : 'نوبت اصلی (۳۵ ثانیه)'}
                          style={{
                            position: 'relative',
                            width: 46,
                            height: 46,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: '50%',
                            background: 'rgba(11,19,38,0.82)',
                            boxShadow: timerUrgent
                              ? '0 0 14px rgba(239,68,68,0.55)'
                              : '0 0 12px rgba(244,200,91,0.28)'
                          }}
                        >
                          <svg width="46" height="46" viewBox="0 0 46 46" style={{ transform: 'rotate(-90deg)' }}>
                            <circle
                              cx="23"
                              cy="23"
                              r={ringRadius}
                              fill="none"
                              stroke="rgba(255,255,255,0.14)"
                              strokeWidth="3.5"
                            />
                            <circle
                              cx="23"
                              cy="23"
                              r={ringRadius}
                              fill="none"
                              stroke={
                                timerUrgent ? '#ef4444' : countdown.isSubDecision ? '#f59e0b' : 'var(--accent-glow)'
                              }
                              strokeWidth="3.5"
                              strokeLinecap="round"
                              strokeDasharray={ringCircumference}
                              strokeDashoffset={ringDashOffset}
                              style={{ transition: 'stroke-dashoffset 0.25s linear, stroke 0.2s ease' }}
                            />
                          </svg>
                          <span
                            style={{
                              position: 'absolute',
                              fontSize: 12,
                              fontWeight: 900,
                              color: timerUrgent ? '#fca5a5' : '#fef3c7'
                            }}
                          >
                            {toFa(countdown.remainingSeconds)}
                          </span>
                        </div>
                      )}
                    </div>

                    <div
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: '#fef3c7',
                        background: 'rgba(0,0,0,0.62)',
                        padding: '4px 12px',
                        borderRadius: 999,
                        border: '1px solid rgba(255,255,255,0.16)'
                      }}
                    >
                      نوبت: {active.name} • مجموع {toFa(state.lastDice[0] + state.lastDice[1] + state.movementShift)}
                    </div>

                    {!active.isAI && state.phase !== 'game_over' && (
                      <div className="flex-center" style={{ flexWrap: 'wrap', gap: 8 }}>
                        {state.phase === 'pre_roll' && !active.inJail && (
                          <>
                            <button
                              type="button"
                              onClick={triggerRoll}
                              className="cta-luminous"
                              style={{ padding: '9px 22px', borderRadius: 999, fontSize: 12 }}
                            >
                              🎲 پرتاب تاس و حرکت {humanTok.symbol}
                            </button>
                            {active.tokenId === 'arash' &&
                              active.powerReady &&
                              (RAILROAD_TILES as readonly number[]).includes(active.position) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const target = RAILROAD_TILES.find((id) => id !== active.position)!;
                                    onSendIntent({ type: 'FLY_ARASH', targetRailroadId: target });
                                  }}
                                  className="btn-ghost-gold"
                                  style={{ padding: '9px 14px', borderRadius: 999, fontSize: 12 }}
                                >
                                  🏹 پرواز آرش
                                </button>
                              )}
                          </>
                        )}

                        {state.phase === 'pre_roll' && active.inJail && (
                          <>
                            <button
                              type="button"
                              onClick={triggerRoll}
                              className="cta-luminous"
                              style={{ padding: '9px 18px', borderRadius: 999, fontSize: 12 }}
                            >
                              🎲 تاس آزادی
                            </button>
                            {active.money >= 50 && (
                              <button
                                type="button"
                                onClick={() => onSendIntent({ type: 'LEAVE_JAIL', method: 'pay' })}
                                className="btn-ghost-gold"
                                style={{ padding: '9px 14px', borderRadius: 999, fontSize: 12 }}
                              >
                                💰 پرداخت ۵۰ زر
                              </button>
                            )}
                            {active.jailFreeCards.length > 0 && (
                              <button
                                type="button"
                                onClick={() => onSendIntent({ type: 'LEAVE_JAIL', method: 'card' })}
                                className="btn-ghost-gold"
                                style={{ padding: '9px 14px', borderRadius: 999, fontSize: 12 }}
                              >
                                🗝️ کارت آزادی
                              </button>
                            )}
                          </>
                        )}

                        {state.phase === 'dice_decision' && (
                          <>
                            <button
                              type="button"
                              onClick={() => onSendIntent({ type: 'CONFIRM_DICE_MOVE' })}
                              className="cta-luminous"
                              style={{ padding: '9px 20px', borderRadius: 999, fontSize: 12 }}
                            >
                              🐎 حرکت ({toFa(state.lastDice[0] + state.lastDice[1] + state.movementShift)})
                            </button>
                            {active.farrahRerollReady && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onSendIntent({ type: 'USE_FARRAH_REROLL', dieIndex: 0 })}
                                  className="btn-ghost-gold"
                                  style={{ padding: '8px 12px', borderRadius: 999, fontSize: 11 }}
                                >
                                  ✨ بازپرتاب ۱
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onSendIntent({ type: 'USE_FARRAH_REROLL', dieIndex: 1 })}
                                  className="btn-ghost-gold"
                                  style={{ padding: '8px 12px', borderRadius: 999, fontSize: 11 }}
                                >
                                  ✨ بازپرتاب ۲
                                </button>
                              </>
                            )}
                            {active.tokenId === 'rakhsh' && active.powerReady && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onSendIntent({ type: 'USE_RAKHSH_SHIFT', delta: 1 })}
                                  className="btn-ghost-gold"
                                  style={{ padding: '8px 10px', borderRadius: 999, fontSize: 11 }}
                                >
                                  🐎 +۱
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onSendIntent({ type: 'USE_RAKHSH_SHIFT', delta: -1 })}
                                  className="btn-ghost-gold"
                                  style={{ padding: '8px 10px', borderRadius: 999, fontSize: 11 }}
                                >
                                  🐎 -۱
                                </button>
                              </>
                            )}
                          </>
                        )}

                        {state.phase === 'landed_unowned' && (
                          <>
                            <button
                              type="button"
                              onClick={() => onSendIntent({ type: 'BUY_PROPERTY' })}
                              className="cta-luminous"
                              style={{ padding: '9px 18px', borderRadius: 999, fontSize: 12 }}
                            >
                              🏰 خرید ({toFa(TILES[active.position].price || 0)} زر)
                            </button>
                            <button
                              type="button"
                              onClick={() => onSendIntent({ type: 'DECLINE_TO_AUCTION' })}
                              className="btn-crimson"
                              style={{ padding: '9px 16px', borderRadius: 999, fontSize: 12 }}
                            >
                              🔨 مزایده
                            </button>
                          </>
                        )}

                        {state.phase === 'rent_decision' && state.pendingRent && (
                          <>
                            <button
                              type="button"
                              onClick={() => onSendIntent({ type: 'RESOLVE_RENT', choice: 'pay' })}
                              className="btn-crimson"
                              style={{ padding: '9px 16px', borderRadius: 999, fontSize: 12 }}
                            >
                              💰 پرداخت ({toFa(state.pendingRent.amount)})
                            </button>
                            {state.pendingRent.canUseGorz && (
                              <button
                                type="button"
                                onClick={() => onSendIntent({ type: 'RESOLVE_RENT', choice: 'gorz' })}
                                className="cta-luminous"
                                style={{ padding: '9px 14px', borderRadius: 999, fontSize: 12 }}
                              >
                                🔨 گُرز (نصف)
                              </button>
                            )}
                            {state.pendingRent.ownerOnTile && (
                              <button
                                type="button"
                                onClick={() => onSendIntent({ type: 'RESOLVE_RENT', choice: 'duel_rent' })}
                                className="btn-ghost-gold"
                                style={{ padding: '9px 14px', borderRadius: 999, fontSize: 12 }}
                              >
                                ⚔️ رَزمِ معافیت
                              </button>
                            )}
                          </>
                        )}

                        {state.phase === 'post_action' && (
                          <button
                            type="button"
                            onClick={() => onSendIntent({ type: 'END_TURN' })}
                            className="cta-luminous"
                            style={{ padding: '9px 22px', borderRadius: 999, fontSize: 12 }}
                          >
                            {state.rolledDoublesThisTurn ? '🎲 تاس مجدد' : '⏭️ پایان نوبت'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Compact live ticker + Dual Card Decks (پیکِ سروش & گنج‌نامه) */}
                  <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div className="log-scroll">
                      {state.logs.slice(0, 4).map((l) => (
                        <div key={l.id}>{l.text}</div>
                      ))}
                    </div>
                    <div className="flex-center" style={{ gap: 10, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        disabled={!canPeekDecks}
                        onClick={() => onSendIntent({ type: 'PEEK_CARDS', deckType: 'chance' })}
                        className="deck-pill deck-chance"
                        title={canPeekDecks ? 'مشاهدهٔ ۳ کارت بالای پیکِ سروش با جامِ جَم' : 'دستهٔ کارت‌های پیکِ سروش'}
                      >
                        🕊️ پیکِ سروش ({toFa(state.decks.chance.length)})
                      </button>
                      <button
                        type="button"
                        disabled={!canPeekDecks}
                        onClick={() => onSendIntent({ type: 'PEEK_CARDS', deckType: 'chest' })}
                        className="deck-pill deck-chest"
                        title={canPeekDecks ? 'مشاهدهٔ ۳ کارت بالای گنج‌نامه با جامِ جَم' : 'دستهٔ کارت‌های گنج‌نامه'}
                      >
                        📜 گنج‌نامه ({toFa(state.decks.chest.length)})
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* LEFT HUD COLUMN (3fr): OGIVAL PERSIAN ARCH TERRITORY DEED CARD */}
        <div className="stack-16">
          <div className="tazhib-card" style={{ padding: 16, overflow: 'hidden' }}>
            <div className="flex-between" style={{ marginBottom: 8 }}>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(252,211,77,0.9)' }}>
                سندِ سرزمینِ انتخاب‌شده (#{toFa(selectedTile.id)})
              </span>
              {deedSchedule.isSafeZone && (
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: 'rgba(34,197,94,0.18)',
                    color: '#86efac',
                    border: '1px solid rgba(34,197,94,0.35)'
                  }}
                >
                  🛡️ خانهٔ امن
                </span>
              )}
            </div>

            {selectedGroup && (
              <div
                style={{
                  height: 6,
                  borderRadius: 999,
                  background: selectedGroup.color,
                  marginBottom: 8,
                  boxShadow: `0 0 12px ${selectedGroup.color}`
                }}
              />
            )}

            <div
              className="persian-arch"
              style={{
                position: 'relative',
                height: 170,
                overflow: 'hidden',
                border: `2px solid ${selectedGroup?.color || 'rgba(252,211,77,0.58)'}`,
                boxShadow: '0 0 24px -4px var(--gold-soft)'
              }}
            >
              {selectedArt && (
                <img
                  src={selectedArt}
                  alt={selectedTile.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              )}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: 'linear-gradient(to top, rgba(0,0,0,0.92), transparent 65%)'
                }}
              />
              <div style={{ position: 'absolute', bottom: 10, right: 12, left: 12 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent-glow)' }}>
                  {selectedGroup ? selectedGroup.name : 'حریمِ اساطیری'}
                </div>
                <div className="gold-text" style={{ fontSize: 18, fontWeight: 900 }}>
                  {selectedTile.name}
                </div>
              </div>
            </div>

            <p style={{ fontSize: 11.5, color: '#cbd5e1', lineHeight: 1.75, margin: '10px 0' }}>
              {selectedTile.lore}
            </p>

            {/* Full Rent Table */}
            {deedSchedule.rows.length > 0 && (
              <div className="deed-rent-table" aria-label="جدول راهداری سرزمین">
                <div className="deed-rent-title">جدول راهداری (زرِ کیانی)</div>
                {deedSchedule.rows.map((row) => {
                  const isCurrentLevel =
                    deedSchedule.kind === 'property' &&
                    selectedProp?.ownerId &&
                    row.level !== undefined &&
                    row.level === selectedProp.level;
                  return (
                    <div
                      key={row.label}
                      className={`deed-rent-row ${isCurrentLevel ? 'active-tier' : ''}`}
                    >
                      <span>{row.label}</span>
                      <span style={{ fontWeight: 800, color: isCurrentLevel ? 'var(--accent-glow)' : '#fde68a' }}>
                        {toFa(row.valueText)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Price / Build Cost / Mortgage grid */}
            {(deedSchedule.price || deedSchedule.buildCost || deedSchedule.mortgage) && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 8,
                  textAlign: 'center',
                  margin: '10px 0'
                }}
              >
                {deedSchedule.price !== null && (
                  <div className="deed-stat-box">
                    <div className="muted-sm">{selectedTile.type === 'tax' ? 'مبلغ خراج' : 'بهای خرید'}</div>
                    <div style={{ fontSize: 14, fontWeight: 900, color: '#fde68a', marginTop: 2 }}>
                      {toFa(deedSchedule.price)} زر
                    </div>
                  </div>
                )}
                {deedSchedule.buildCost !== null && (
                  <div className="deed-stat-box highlight">
                    <div style={{ fontSize: 10, color: 'var(--accent-glow)' }}>بهای کاروانسرا / دژ</div>
                    <div style={{ fontSize: 14, fontWeight: 900, color: '#fff', marginTop: 2 }}>
                      {toFa(deedSchedule.buildCost)} زر
                    </div>
                  </div>
                )}
                {deedSchedule.mortgage !== null && (
                  <div className="deed-stat-box">
                    <div className="muted-sm">ارزش رهن</div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#e2e8f0', marginTop: 2 }}>
                      {toFa(deedSchedule.mortgage)} زر
                    </div>
                  </div>
                )}
                {deedSchedule.unmortgageStandard !== null && (
                  <div className="deed-stat-box">
                    <div className="muted-sm">فک رهن</div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#e2e8f0', marginTop: 2 }}>
                      {toFa(deedSchedule.unmortgageStandard)} زر
                    </div>
                  </div>
                )}
              </div>
            )}

            {selectedProp && (
              <div
                className="flex-between"
                style={{
                  fontSize: 11.5,
                  color: '#fde68a',
                  fontWeight: 700,
                  marginBottom: 10,
                  padding: '6px 10px',
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.04)'
                }}
              >
                <span>
                  مرزبان:{' '}
                  {selectedProp.ownerId
                    ? state.players.find((p) => p.id === selectedProp.ownerId)?.name.replace(' (هوش مصنوعی)', '')
                    : 'آزاد'}
                </span>
                {selectedTile.type === 'property' && (
                  <span style={{ color: 'var(--accent-glow)' }}>
                    {selectedProp.level === 5
                      ? '🏯 دژِ شاهی'
                      : selectedProp.level > 0
                        ? `🏕️ ${toFa(selectedProp.level)} کاروانسرا`
                        : selectedProp.mortgaged
                          ? '📜 در رهن'
                          : 'بدون بنا'}
                  </span>
                )}
              </div>
            )}

            {/* Contextual Deed Actions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {selectedOwnedByActive && canQuickActOnSelected && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  {selectedTile.type === 'property' && (
                    <button
                      type="button"
                      disabled={!selectedBuildCheck.ok}
                      onClick={() => onSendIntent({ type: 'BUILD', tileId: selectedTile.id })}
                      className="cta-luminous"
                      style={{
                        padding: '8px 10px',
                        borderRadius: 12,
                        fontSize: 11,
                        opacity: selectedBuildCheck.ok ? 1 : 0.4
                      }}
                    >
                      {selectedProp.level === 4 ? '🏯 ساخت دژ شاهی' : '🏕️ ساخت کاروانسرا'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSendIntent({ type: 'TOGGLE_MORTGAGE', tileId: selectedTile.id })}
                    className="btn-ghost-gold"
                    style={{ padding: '8px 10px', borderRadius: 12, fontSize: 11 }}
                  >
                    {selectedProp.mortgaged ? '📜 فک رهن' : '📜 رهن سرزمین'}
                  </button>
                  {selectedTile.type === 'property' && selectedProp.level > 0 && (
                    <button
                      type="button"
                      onClick={() => onSendIntent({ type: 'SELL_BUILDING', tileId: selectedTile.id })}
                      className="btn-crimson"
                      style={{ gridColumn: '1 / -1', padding: '7px 10px', borderRadius: 12, fontSize: 11 }}
                    >
                      فروش بنا (+{toFa(Math.floor((selectedTile.buildCost || 0) / 2))} زر)
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={onOpenManage}
                className="cta-luminous"
                style={{ width: '100%', padding: '9px 14px', borderRadius: 12, fontSize: 11.5 }}
              >
                🏰 مدیریت تمام املاک و ساخت
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* LIVE MULTIPLAYER OVERLAYS & MODALS */}
      <BoardModals
        state={state}
        assetUrls={assetUrls}
        countdown={countdown}
        showTrade={showTradeModal}
        onCloseTrade={() => setShowTradeModal(false)}
        onSendIntent={onSendIntent}
        onOpenManage={onOpenManage}
        onNewMatch={onNewMatch}
      />

      {/* RAJAZ-KHANI & MYTHOLOGICAL EMOJI WHEEL + ANIMATED TOASTS */}
      {onSendRajaz && (
        <RajazMatchPanel
          players={state.players}
          localPlayerId={human.id}
          catalog={rajazCatalog ?? null}
          toasts={rajazToasts}
          mutedPlayerIds={mutedPlayerIds}
          cooldownRemainingMs={rajazCooldownRemainingMs}
          errorMessage={rajazError}
          onToggleMute={toggleMutePlayer}
          onSendRajaz={onSendRajaz}
          onOpenBrowser={onOpenRajazBrowser}
        />
      )}
    </>
  );
};
