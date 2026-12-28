import React, { useEffect, useMemo, useState } from 'react';
import type { GameState, PlayerIntent, PlayerState, TurnTimerEvent } from '@molk/contracts';
import { COLOR_GROUPS, TILES, TOKENS, type TileDef } from '@molk/game-data';
import { MAX_CYCLES, RAILROAD_TILES, currentPlayer } from '@molk/engine';
import { HERO_ASSET_KEYS, TILE_ASSET_KEYS, TOKEN_ASSET_KEYS } from '@molk/assets';
import { toFa } from '@molk/theme';

interface BoardViewProps {
  state: GameState;
  selectedTileId: number;
  assetUrls: Record<string, string>;
  turnTimer?: TurnTimerEvent | null;
  onSelectTile: (id: number) => void;
  onSendIntent: (intent: PlayerIntent) => void;
  onReclaimControl?: () => void;
  onNewMatch: () => void;
  onOpenManage: () => void;
}

const SUB_DECISION_PHASES = new Set([
  'auction',
  'duel_offer',
  'duel_resolve',
  'rent_decision',
  'card_drawn'
]);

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

function getTileGridPos(tileId: number): { row: number; col: number; isCorner: boolean } {
  if (tileId >= 0 && tileId <= 10) {
    // Bottom row: 0 at bottom-right (11,11) -> 10 at bottom-left (11,1)
    return { row: 11, col: 11 - tileId, isCorner: tileId === 0 || tileId === 10 };
  }
  if (tileId >= 11 && tileId <= 19) {
    // Left column: 11 at (10,1) -> 19 at (2,1)
    return { row: 11 - (tileId - 10), col: 1, isCorner: false };
  }
  if (tileId >= 20 && tileId <= 30) {
    // Top row: 20 at top-left (1,1) -> 30 at top-right (1,11)
    return { row: 1, col: tileId - 19, isCorner: tileId === 20 || tileId === 30 };
  }
  // Right column: 31 at (2,11) -> 39 at (10,11)
  return { row: tileId - 29, col: 11, isCorner: false };
}

function tileEmoji(tile: TileDef): string {
  switch (tile.type) {
    case 'go': return '☀️';
    case 'jail': return '⛓️';
    case 'free': return '🛡️';
    case 'go_jail': return '🕳️';
    case 'chance': return '🕊️';
    case 'chest': return '📜';
    case 'tax': return '⚖️';
    case 'railroad': return '🐎';
    case 'utility': return tile.id === 12 ? '💧' : '🔥';
    default: return tile.isMazandaran ? '🌲' : '';
  }
}

export const BoardView: React.FC<BoardViewProps> = ({
  state,
  selectedTileId,
  assetUrls,
  turnTimer,
  onSelectTile,
  onSendIntent,
  onReclaimControl,
  onNewMatch,
  onOpenManage
}) => {
  const [rolling, setRolling] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [localPhaseStartMs, setLocalPhaseStartMs] = useState(() => Date.now());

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

  const countdown = useMemo(() => {
    if (state.phase === 'game_over') {
      return { totalSeconds: 35, remainingSeconds: 0, ratio: 0, isSubDecision: false };
    }
    if (turnTimer) {
      const endsAt = Date.parse(turnTimer.endsAtUtc);
      const total = Math.max(1, turnTimer.durationSeconds);
      const remMs = Math.max(0, endsAt - nowMs);
      return {
        totalSeconds: total,
        remainingSeconds: Math.ceil(remMs / 1000),
        ratio: Math.max(0, Math.min(1, remMs / (total * 1000))),
        isSubDecision: turnTimer.isSubDecision
      };
    }
    const isSub = SUB_DECISION_PHASES.has(state.phase);
    const total = isSub ? 15 : 35;
    const remMs = Math.max(0, localPhaseStartMs + total * 1000 - nowMs);
    return {
      totalSeconds: total,
      remainingSeconds: Math.ceil(remMs / 1000),
      ratio: Math.max(0, Math.min(1, remMs / (total * 1000))),
      isSubDecision: isSub
    };
  }, [state.phase, turnTimer, nowMs, localPhaseStartMs]);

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

  const triggerRoll = () => {
    setRolling(true);
    setTimeout(() => {
      onSendIntent({ type: 'START_ROLL' });
      setRolling(false);
    }, 320);
  };

  return (
    <section className="board-layout">
      {/* RIGHT HUD COLUMN (3fr): ACTIVE HERO + PLAYERS */}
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
              <div className="gold-text" style={{ fontSize: 18, fontWeight: 900, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {human.name.replace(' (شما)', '')}
              </div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#fde68a', marginTop: 2 }}>
                {toFa(human.money)} زرِ کیانی
              </div>
            </div>
          </div>

          <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid rgba(252,211,77,0.16)', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="flex-between" style={{ fontSize: 12 }}>
              <span style={{ color: '#cbd5e1' }}>نشان‌های فَرّه</span>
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

            <div>
              <div className="flex-between" style={{ fontSize: 11, marginBottom: 4 }}>
                <span style={{ color: '#cbd5e1' }}>پیشرفت هفت‌خوان</span>
                <span style={{ color: '#fcd34d', fontWeight: 700 }}>خوان {toFa(Math.max(1, human.haftKhan))} از ۷</span>
              </div>
              <div className="bar-track">
                <div
                  className="bar-fill-luminous"
                  style={{ width: `${Math.min(100, Math.max(14, (Math.max(1, human.haftKhan) / 7) * 100))}%`, boxShadow: 'none' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button
                type="button"
                onClick={onOpenManage}
                className="cta-luminous"
                style={{ flex: 1, padding: '8px 10px', borderRadius: 12, fontSize: 11 }}
              >
                🏰 املاک و ساخت
              </button>
              <button
                type="button"
                onClick={onNewMatch}
                className="btn-ghost-gold"
                style={{ padding: '8px 12px', borderRadius: 12, fontSize: 11 }}
              >
                بازی جدید
              </button>
            </div>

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
          <div className="gold-text" style={{ fontSize: 12.5, fontWeight: 900 }}>پهلوانان در میدان</div>
          {state.players.map((p) => {
            const tok = TOKENS.find((t) => t.id === p.tokenId) || TOKENS[0];
            const tokArt = assetUrls[TOKEN_ASSET_KEYS[p.tokenId]];
            const isAct = p.id === active.id;
            const tileHere = TILES[p.position]?.name || '';
            const presence = getPlayerPresenceBadge(p);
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
                        border: isAct ? '1.5px solid var(--accent-glow)' : '1px solid rgba(252,211,77,0.45)',
                        flexShrink: 0
                      }}
                    />
                  ) : (
                    <span>{tok.symbol}</span>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                      <span style={{ fontSize: 12, fontWeight: isAct ? 800 : 700, color: isAct ? '#fff' : '#e2e8f0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {p.name.replace(' (هوش مصنوعی)', '')}
                      </span>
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
                    </div>
                    <div style={{ fontSize: 10, color: isAct ? 'var(--accent-glow)' : '#94a3b8' }}>
                      خانه: {tileHere}
                    </div>
                  </div>
                </div>
                <span style={{ fontSize: 12, fontWeight: 900, color: '#fde68a', flexShrink: 0 }}>
                  {toFa(p.money)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* CENTER STAGE (6fr): ORNATE PERSIAN TAZHIB 40-TILE GAME BOARD */}
      <div>
        <div className="board-outer">
          <svg className="crest-top" width="140" height="22" viewBox="0 0 160 26">
            <path d="M10,16 Q46,14 80,2 Q114,14 150,16" fill="#0b1326" stroke="#f4c85b" strokeWidth="1.8" />
            <polygon points="80,3 87,13 80,22 73,13" fill="var(--accent-glow)" stroke="#fff4cc" strokeWidth="1.2" />
          </svg>

          <div className="board-grid-11">
            {TILES.map((tile) => {
              const { row, col, isCorner } = getTileGridPos(tile.id);
              const prop = state.properties[tile.id];
              const groupInfo = tile.group ? COLOR_GROUPS[tile.group] : null;
              const owner = prop?.ownerId ? state.players.find((p) => p.id === prop.ownerId) : null;
              const ownerTok = owner ? TOKENS.find((t) => t.id === owner.tokenId) : null;
              const artUri = assetUrls[TILE_ASSET_KEYS[tile.id]];
              const playersHere = state.players.filter((p) => !p.bankrupt && p.position === tile.id);
              const isSelected = selectedTileId === tile.id;

              return (
                <button
                  type="button"
                  key={tile.id}
                  onClick={() => onSelectTile(tile.id)}
                  className={`b-tile ${isSelected ? 'selected' : ''} ${isCorner ? 'b-tile-corner' : ''} ${prop?.mortgaged ? 'mortgaged' : ''}`}
                  style={{ gridRow: row, gridColumn: col }}
                  title={tile.name}
                >
                  {artUri && <img src={artUri} alt="" className="b-tile-img" />}
                  <div className="b-tile-scrim" />

                  {tile.type === 'property' && groupInfo && (
                    <div className="b-tile-band" style={{ background: groupInfo.color }} />
                  )}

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
                  padding: 14,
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
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent-glow)', boxShadow: '0 0 8px var(--accent-glow)' }} />
                  <span className="gold-text" style={{ fontSize: 12, fontWeight: 900 }}>
                    سپهر {toFa(Math.min(state.cycle, MAX_CYCLES))} از {toFa(MAX_CYCLES)} • حریمِ جامِ جَم
                  </span>
                </div>

                {/* Live Dice, Turn Countdown Ring & Action Buttons */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                  <div className="flex-center" style={{ gap: 12 }}>
                    <div className={`die-3d ${rolling ? 'die-rolling' : ''}`}>{toFa(state.lastDice[0])}</div>
                    <div className={`die-3d ${rolling ? 'die-rolling' : ''}`}>{toFa(state.lastDice[1])}</div>

                    {state.phase !== 'game_over' && (
                      <div
                        aria-label={countdown.isSubDecision ? 'شمارشگر تصمیم فرعی' : 'شمارشگر نوبت اصلی'}
                        title={`${countdown.isSubDecision ? 'تصمیم فرعی (۱۵ ثانیه)' : 'نوبت اصلی (۳۵ ثانیه)'}`}
                        style={{
                          position: 'relative',
                          width: 46,
                          height: 46,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: '50%',
                          background: 'rgba(11,19,38,0.82)',
                          boxShadow: timerUrgent ? '0 0 14px rgba(239,68,68,0.55)' : '0 0 12px rgba(244,200,91,0.28)'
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
                            stroke={timerUrgent ? '#ef4444' : countdown.isSubDecision ? '#f59e0b' : 'var(--accent-glow)'}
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

                {/* Event log + Decks */}
                <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="log-scroll">
                    {state.logs.slice(0, 6).map((l) => (
                      <div key={l.id}>{l.text}</div>
                    ))}
                  </div>
                  <div className="flex-center" style={{ gap: 10 }}>
                    <span
                      style={{
                        padding: '5px 12px',
                        borderRadius: 12,
                        background: 'rgba(13,148,136,0.26)',
                        border: '1px solid rgba(45,212,191,0.4)',
                        fontSize: 11,
                        fontWeight: 700,
                        color: '#99f6e4',
                        boxShadow: '0 0 14px rgba(27,228,212,0.2)'
                      }}
                    >
                      کارت پیکِ سروش
                    </span>
                    <span
                      style={{
                        padding: '5px 12px',
                        borderRadius: 12,
                        background: 'rgba(180,83,9,0.26)',
                        border: '1px solid rgba(251,191,36,0.4)',
                        fontSize: 11,
                        fontWeight: 700,
                        color: '#fde68a',
                        boxShadow: '0 0 14px rgba(244,200,91,0.2)'
                      }}
                    >
                      کارت گنج‌نامه
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* LEFT HUD COLUMN (3fr): PERSIAN ARCH TERRITORY DEED CARD */}
      <div className="stack-16">
        <div className="tazhib-card" style={{ padding: 16, overflow: 'hidden' }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(252,211,77,0.9)', marginBottom: 8 }}>
            سندِ سرزمینِ انتخاب‌شده
          </div>

          <div
            className="persian-arch"
            style={{
              position: 'relative',
              height: 185,
              overflow: 'hidden',
              border: '2px solid rgba(252,211,77,0.58)',
              boxShadow: '0 0 24px -4px var(--gold-soft)'
            }}
          >
            {selectedArt && (
              <img src={selectedArt} alt={selectedTile.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            )}
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.92), transparent 65%)' }} />
            <div style={{ position: 'absolute', bottom: 10, right: 12, left: 12 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent-glow)' }}>
                {selectedGroup ? selectedGroup.name : 'حریمِ اساطیری'}
              </div>
              <div className="gold-text" style={{ fontSize: 18, fontWeight: 900 }}>{selectedTile.name}</div>
            </div>
          </div>

          <p style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.8, margin: '12px 0' }}>
            {selectedTile.lore}
          </p>

          {(selectedTile.price || selectedTile.buildCost || selectedTile.mortgage) && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, textAlign: 'center', marginBottom: 12 }}>
              <div style={{ padding: 10, borderRadius: 12, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(252,211,77,0.2)' }}>
                <div style={{ fontSize: 10, color: '#94a3b8' }}>بهای خرید</div>
                <div style={{ fontSize: 15, fontWeight: 900, color: '#fde68a', marginTop: 2 }}>
                  {toFa(selectedTile.price || 0)} زر
                </div>
              </div>
              <div style={{ padding: 10, borderRadius: 12, background: 'var(--accent-glow-faint)', border: '1px solid var(--accent-glow-soft)' }}>
                <div style={{ fontSize: 10, color: 'var(--accent-glow)' }}>ساخت / رهن</div>
                <div style={{ fontSize: 15, fontWeight: 900, color: '#fff', marginTop: 2 }}>
                  {toFa(selectedTile.buildCost || selectedTile.mortgage || 0)} زر
                </div>
              </div>
            </div>
          )}

          {selectedProp && (
            <div style={{ fontSize: 11.5, color: '#fde68a', fontWeight: 700, marginBottom: 10 }}>
              مرزبان:{' '}
              {selectedProp.ownerId
                ? state.players.find((p) => p.id === selectedProp.ownerId)?.name
                : 'آزاد'}
            </div>
          )}

          <button
            type="button"
            onClick={onOpenManage}
            className="cta-luminous"
            style={{ width: '100%', padding: '10px 14px', borderRadius: 12, fontSize: 12 }}
          >
            مدیریت املاک و نصبِ درفش
          </button>
        </div>

        <div className="tazhib-card" style={{ padding: 16, fontSize: 12, color: '#cbd5e1', lineHeight: 1.7 }}>
          <div className="gold-text" style={{ fontWeight: 900, marginBottom: 6 }}>ویژگی‌های بصری فعال</div>
          <ul style={{ margin: 0, paddingRight: 18, fontSize: 11, color: 'rgba(203,213,225,0.9)' }}>
            <li>قاب‌های تذهیب شمسه و ترنج با نورِ مرزی</li>
            <li>استفاده از نقاشی‌های واقعی شاهنامه داخل هر خانه</li>
            <li>تاس سه‌بعدی ابسیدین-طلایی و مهره‌های نورانی</li>
          </ul>
        </div>
      </div>
    </section>
  );
};
