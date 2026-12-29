import React from 'react';
import type { GameState, PlayerIntent, PlayerState } from '@molk/contracts';
import { TILES, type TOKENS } from '@molk/game-data';
import { MAX_CYCLES, RAILROAD_TILES } from '@molk/engine';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';
import type { TurnCountdownView } from '../lib/boardLayout';

export interface BoardCenterSanctuaryProps {
  state: GameState;
  active: PlayerState;
  humanTok: (typeof TOKENS)[number];
  assetUrls: Record<string, string>;
  countdown: TurnCountdownView;
  rolling: boolean;
  canPeekDecks: boolean;
  onTriggerRoll: () => void;
  onSendIntent: (intent: PlayerIntent) => void;
}

export const BoardCenterSanctuary: React.FC<BoardCenterSanctuaryProps> = ({
  state,
  active,
  humanTok,
  assetUrls,
  countdown,
  rolling,
  canPeekDecks,
  onTriggerRoll,
  onSendIntent
}) => {
  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - countdown.ratio);
  const timerUrgent = countdown.remainingSeconds <= 8 && state.phase !== 'game_over';

  return (
    <div className="board-center-cell">
      {assetUrls.board_center && (
        <img
          src={assetUrls.board_center}
          alt={t('board.center.artworkAlt')}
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
            {t('board.center.cycleLabel', {
              current: toFa(Math.min(state.cycle, MAX_CYCLES)),
              max: toFa(MAX_CYCLES)
            })}
          </span>
        </div>

        {/* Live 3D Dice, Preserved #4 Turn Countdown Ring & Action Buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 9 }}>
          <div className="flex-center" style={{ gap: 12 }}>
            <div className={`die-3d ${rolling ? 'die-rolling' : ''}`}>{toFa(state.lastDice[0])}</div>
            <div className={`die-3d ${rolling ? 'die-rolling' : ''}`}>{toFa(state.lastDice[1])}</div>

            {state.phase !== 'game_over' && (
              <div
                aria-label={
                  countdown.isSubDecision
                    ? t('board.center.subDecisionTimerAria')
                    : t('board.center.mainTurnTimerAria')
                }
                title={
                  countdown.isSubDecision
                    ? t('board.center.subDecisionTimerTitle')
                    : t('board.center.mainTurnTimerTitle')
                }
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
            {t('board.center.turnAndSum', {
              name: active.name,
              sum: toFa(state.lastDice[0] + state.lastDice[1] + state.movementShift)
            })}
          </div>

          {!active.isAI && state.phase !== 'game_over' && (
            <div className="flex-center" style={{ flexWrap: 'wrap', gap: 8 }}>
              {state.phase === 'pre_roll' && !active.inJail && (
                <>
                  <button
                    type="button"
                    onClick={onTriggerRoll}
                    className="cta-luminous"
                    style={{ padding: '9px 22px', borderRadius: 999, fontSize: 12 }}
                  >
                    {t('board.center.rollAndMove', { symbol: humanTok.symbol })}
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
                        {t('board.center.arashFly')}
                      </button>
                    )}
                </>
              )}

              {state.phase === 'pre_roll' && active.inJail && (
                <>
                  <button
                    type="button"
                    onClick={onTriggerRoll}
                    className="cta-luminous"
                    style={{ padding: '9px 18px', borderRadius: 999, fontSize: 12 }}
                  >
                    {t('board.center.jailRoll')}
                  </button>
                  {active.money >= 50 && (
                    <button
                      type="button"
                      onClick={() => onSendIntent({ type: 'LEAVE_JAIL', method: 'pay' })}
                      className="btn-ghost-gold"
                      style={{ padding: '9px 14px', borderRadius: 999, fontSize: 12 }}
                    >
                      {t('board.center.jailPay')}
                    </button>
                  )}
                  {active.jailFreeCards.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onSendIntent({ type: 'LEAVE_JAIL', method: 'card' })}
                      className="btn-ghost-gold"
                      style={{ padding: '9px 14px', borderRadius: 999, fontSize: 12 }}
                    >
                      {t('board.center.jailCard')}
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
                    {t('board.center.moveButton', {
                      sum: toFa(state.lastDice[0] + state.lastDice[1] + state.movementShift)
                    })}
                  </button>
                  {active.farrahRerollReady && (
                    <>
                      <button
                        type="button"
                        onClick={() => onSendIntent({ type: 'USE_FARRAH_REROLL', dieIndex: 0 })}
                        className="btn-ghost-gold"
                        style={{ padding: '8px 12px', borderRadius: 999, fontSize: 11 }}
                      >
                        {t('board.center.reroll1')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSendIntent({ type: 'USE_FARRAH_REROLL', dieIndex: 1 })}
                        className="btn-ghost-gold"
                        style={{ padding: '8px 12px', borderRadius: 999, fontSize: 11 }}
                      >
                        {t('board.center.reroll2')}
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
                        {t('board.center.rakhshPlus')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSendIntent({ type: 'USE_RAKHSH_SHIFT', delta: -1 })}
                        className="btn-ghost-gold"
                        style={{ padding: '8px 10px', borderRadius: 999, fontSize: 11 }}
                      >
                        {t('board.center.rakhshMinus')}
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
                    {t('board.center.buyButton', { price: toFa(TILES[active.position].price || 0) })}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendIntent({ type: 'DECLINE_TO_AUCTION' })}
                    className="btn-crimson"
                    style={{ padding: '9px 16px', borderRadius: 999, fontSize: 12 }}
                  >
                    {t('board.center.auctionButton')}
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
                    {t('board.center.payRentButton', { amount: toFa(state.pendingRent.amount) })}
                  </button>
                  {state.pendingRent.canUseGorz && (
                    <button
                      type="button"
                      onClick={() => onSendIntent({ type: 'RESOLVE_RENT', choice: 'gorz' })}
                      className="cta-luminous"
                      style={{ padding: '9px 14px', borderRadius: 999, fontSize: 12 }}
                    >
                      {t('board.center.gorzHalfButton')}
                    </button>
                  )}
                  {state.pendingRent.ownerOnTile && (
                    <button
                      type="button"
                      onClick={() => onSendIntent({ type: 'RESOLVE_RENT', choice: 'duel_rent' })}
                      className="btn-ghost-gold"
                      style={{ padding: '9px 14px', borderRadius: 999, fontSize: 12 }}
                    >
                      {t('board.center.duelRentButton')}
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
                  {state.rolledDoublesThisTurn ? t('board.center.rollAgain') : t('board.center.endTurn')}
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
              title={
                canPeekDecks ? t('board.center.chancePeekTitle') : t('board.center.chanceDeckTitle')
              }
            >
              {t('board.center.chanceDeckPill', { count: toFa(state.decks.chance.length) })}
            </button>
            <button
              type="button"
              disabled={!canPeekDecks}
              onClick={() => onSendIntent({ type: 'PEEK_CARDS', deckType: 'chest' })}
              className="deck-pill deck-chest"
              title={
                canPeekDecks ? t('board.center.chestPeekTitle') : t('board.center.chestDeckTitle')
              }
            >
              {t('board.center.chestDeckPill', { count: toFa(state.decks.chest.length) })}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
