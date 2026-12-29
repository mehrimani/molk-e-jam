import React from 'react';
import { StyleSheet, View } from 'react-native';
import { TILES } from '@molk/game-data';
import { GamePhases, type GameState, type PlayerIntent } from '@molk/contracts';
import { t } from '@molk/i18n';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { GoldButton } from '@/shared/ui';

export interface TurnActionBarProps {
  state: GameState;
  myPlayerId: string;
  isSpectator: boolean;
  onIntent: (intent: PlayerIntent) => void;
}

export function TurnActionBar({ state, myPlayerId, isSpectator, onIntent }: TurnActionBarProps) {
  if (isSpectator) return null;
  const active = state.players[state.currentPlayerIndex];
  const isMyTurn = active?.id === myPlayerId;
  if (!isMyTurn) return null;

  const pendingTile = state.pendingTileId !== null ? TILES[state.pendingTileId] : undefined;

  return (
    <View style={styles.bar}>
      {state.phase === GamePhases.PreRoll ? (
        <>
          <GoldButton label={t('mobile.board.rollDice')} onPress={() => onIntent({ type: 'START_ROLL' })} style={styles.flex} />
          {state.mode === 'advanced' && active.tokenId === 'jam' && active.powerReady ? (
            <>
              <GoldButton
                label={t('mobile.board.peekChanceBtn')}
                onPress={() => onIntent({ type: 'PEEK_CARDS', deckType: 'chance' })}
                variant="accent"
                compact
              />
              <GoldButton
                label={t('mobile.board.peekChestBtn')}
                onPress={() => onIntent({ type: 'PEEK_CARDS', deckType: 'chest' })}
                variant="secondary"
                compact
              />
            </>
          ) : null}
        </>
      ) : null}

      {state.phase === GamePhases.DiceDecision ? (
        <>
          <GoldButton
            label={t('mobile.board.confirmMove')}
            onPress={() => onIntent({ type: 'CONFIRM_DICE_MOVE' })}
            style={styles.flex}
          />
          {active.farrahRerollReady ? (
            <GoldButton
              label={t('mobile.board.farrahReroll')}
              onPress={() => onIntent({ type: 'USE_FARRAH_REROLL', dieIndex: 0 })}
              variant="accent"
              compact
            />
          ) : null}
          {active.tokenId === 'rakhsh' && active.powerReady ? (
            <>
              <GoldButton
                label={t('mobile.board.rakhshPlus')}
                onPress={() => onIntent({ type: 'USE_RAKHSH_SHIFT', delta: 1 })}
                variant="secondary"
                compact
              />
              <GoldButton
                label={t('mobile.board.rakhshMinus')}
                onPress={() => onIntent({ type: 'USE_RAKHSH_SHIFT', delta: -1 })}
                variant="secondary"
                compact
              />
            </>
          ) : null}
        </>
      ) : null}

      {state.phase === GamePhases.LandedUnowned && pendingTile ? (
        <>
          <GoldButton
            label={t('mobile.board.buyProperty', { price: formatFaNumber(pendingTile.price ?? 0) })}
            onPress={() => onIntent({ type: 'BUY_PROPERTY' })}
            style={styles.flex}
          />
          <GoldButton
            label={t('mobile.board.declineAuction')}
            onPress={() => onIntent({ type: 'DECLINE_TO_AUCTION' })}
            variant="secondary"
            style={styles.flex}
          />
        </>
      ) : null}

      {state.phase === GamePhases.RentDecision && state.pendingRent ? (
        <>
          <GoldButton
            label={t('mobile.board.payRent', { amount: formatFaNumber(state.pendingRent.amount) })}
            onPress={() => onIntent({ type: 'RESOLVE_RENT', choice: 'pay' })}
            style={styles.flex}
          />
          {state.pendingRent.canUseGorz ? (
            <GoldButton
              label={t('mobile.board.useGorz')}
              onPress={() => onIntent({ type: 'RESOLVE_RENT', choice: 'gorz' })}
              variant="accent"
              compact
            />
          ) : null}
          {state.pendingRent.ownerOnTile ? (
            <GoldButton
              label={t('mobile.board.challengeDuel')}
              onPress={() => onIntent({ type: 'RESOLVE_RENT', choice: 'duel_rent' })}
              variant="danger"
              compact
            />
          ) : null}
        </>
      ) : null}

      {state.phase === GamePhases.CardDrawn && state.pendingCard ? (
        <>
          <GoldButton
            label={t('mobile.board.resolveCard')}
            onPress={() => onIntent({ type: 'RESOLVE_CARD' })}
            style={styles.flex}
          />
          {state.pendingCard.canSwap ? (
            <GoldButton
              label={t('mobile.board.swapCard')}
              onPress={() => onIntent({ type: 'SIMURGH_SWAP_CARD' })}
              variant="accent"
              compact
            />
          ) : null}
        </>
      ) : null}

      {state.phase === GamePhases.PostAction ? (
        <GoldButton label={t('mobile.board.endTurn')} onPress={() => onIntent({ type: 'END_TURN' })} style={styles.flex} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  flex: { flex: 1, minWidth: 110 }
});
