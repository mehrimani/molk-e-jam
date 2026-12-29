import React from 'react';
import type { GameState, PlayerIntent, PlayerState } from '@molk/contracts';
import { TILES, type TOKENS } from '@molk/game-data';
import { RAILROAD_TILES } from '@molk/engine';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';

interface TurnActionsBarProps {
  state: GameState;
  active: PlayerState;
  humanTok: (typeof TOKENS)[number];
  onTriggerRoll: () => void;
  onSendIntent: (intent: PlayerIntent) => void;
}

export const TurnActionsBar: React.FC<TurnActionsBarProps> = ({
  state,
  active,
  humanTok,
  onTriggerRoll,
  onSendIntent
}) => {
  if (active.isAI || state.phase === 'game_over') return null;

  return (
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
  );
};
