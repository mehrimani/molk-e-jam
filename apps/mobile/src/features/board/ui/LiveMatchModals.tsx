import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { GamePhases, type GameState, type PlayerIntent } from '@molk/contracts';
import { TILES } from '@molk/game-data';
import { t } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { GoldButton, ModalSheet } from '@/shared/ui';
import { CardDrawnModal } from './CardDrawnModal';
import { PeekDeckModal } from './PeekDeckModal';

export interface LiveMatchModalsProps {
  state: GameState;
  myPlayerId: string;
  onIntent: (intent: PlayerIntent) => void;
}

export function LiveMatchModals({ state, myPlayerId, onIntent }: LiveMatchModalsProps) {
  const { palette } = useAppTheme();
  const active = state.players[state.currentPlayerIndex];
  const isMyActiveTurn = active?.id === myPlayerId && !active?.isAI;

  if (state.peekModal && isMyActiveTurn) {
    return (
      <PeekDeckModal
        visible
        peekModal={state.peekModal}
        onIntent={onIntent}
      />
    );
  }

  if (state.phase === GamePhases.CardDrawn && state.pendingCard && isMyActiveTurn) {
    const activeTile = active ? TILES[active.position] : undefined;
    const tileLore =
      activeTile?.type === state.pendingCard.deckType ? activeTile.lore : undefined;
    return (
      <CardDrawnModal
        visible
        pendingCard={state.pendingCard}
        tileLore={tileLore}
        onIntent={onIntent}
      />
    );
  }

  if (state.phase === GamePhases.Auction && state.auction) {
    const bidAmount = state.auction.highestBid + 20;
    return (
      <ModalSheet visible title={t('mobile.board.auctionTitle')} onClose={() => undefined}>
        <Text style={[styles.bigValue, { color: palette.goldBright }]}>
          {formatFaNumber(state.auction.highestBid)} {t('mobile.common.goldUnit')}
        </Text>
        <View style={styles.row}>
          <GoldButton
            label={t('mobile.board.bidPlus', { amount: formatFaNumber(20) })}
            onPress={() => onIntent({ type: 'PLACE_BID', playerId: myPlayerId, amount: bidAmount })}
            style={styles.flex}
          />
          <GoldButton
            label={t('mobile.board.pass')}
            onPress={() => onIntent({ type: 'PASS_BID', playerId: myPlayerId })}
            variant="secondary"
            style={styles.flex}
          />
        </View>
      </ModalSheet>
    );
  }

  if (state.phase === GamePhases.DuelOffer && state.pendingDuel) {
    const opponentId = state.pendingDuel.opponentIds[0];
    return (
      <ModalSheet visible title={t('mobile.board.duelOfferTitle')} onClose={() => undefined}>
        <View style={styles.row}>
          <GoldButton
            label={t('mobile.board.accept')}
            onPress={() => onIntent({ type: 'OFFER_DUEL_DECISION', accept: true, opponentId })}
            variant="danger"
            style={styles.flex}
          />
          <GoldButton
            label={t('mobile.board.pass')}
            onPress={() => onIntent({ type: 'OFFER_DUEL_DECISION', accept: false })}
            variant="secondary"
            style={styles.flex}
          />
        </View>
      </ModalSheet>
    );
  }

  if (state.phase === GamePhases.DuelResolve && state.activeDuel) {
    return (
      <ModalSheet visible title={t('mobile.board.duelResolveTitle')} onClose={() => undefined}>
        <Text style={[styles.bigValue, { color: palette.accent }]}>
          {formatFaNumber(state.activeDuel.challengerRoll)} - {formatFaNumber(state.activeDuel.opponentRoll)}
        </Text>
        <View style={styles.row}>
          <GoldButton
            label={t('mobile.board.farrahReroll')}
            onPress={() => onIntent({ type: 'DUEL_FARRAH_REROLL', playerId: myPlayerId })}
            variant="accent"
            style={styles.flex}
          />
          <GoldButton
            label={t('mobile.board.finalize')}
            onPress={() => onIntent({ type: 'FINALIZE_DUEL' })}
            style={styles.flex}
          />
        </View>
      </ModalSheet>
    );
  }

  if (state.phase === GamePhases.Debt && state.pendingDebt) {
    return (
      <ModalSheet visible title={t('mobile.board.debtTitle')} onClose={() => undefined}>
        <Text style={[styles.bigValue, { color: palette.crimsonBright }]}>
          {formatFaNumber(state.pendingDebt.amount)} {t('mobile.common.goldUnit')}
        </Text>
        <Text style={[styles.body, { color: palette.textMuted }]}>{state.pendingDebt.reason}</Text>
        <View style={styles.row}>
          <GoldButton
            label={t('mobile.board.settleDebt')}
            onPress={() => onIntent({ type: 'SETTLE_DEBT' })}
            style={styles.flex}
          />
          <GoldButton
            label={t('mobile.board.declareBankruptcy')}
            onPress={() => onIntent({ type: 'DECLARE_BANKRUPTCY' })}
            variant="danger"
            style={styles.flex}
          />
        </View>
      </ModalSheet>
    );
  }

  if (state.phase === GamePhases.GameOver && state.winner) {
    return (
      <ModalSheet visible title={t('mobile.board.victoryTitle')} onClose={() => router.back()}>
        <Text style={[styles.body, { color: palette.goldBright }]}>{state.winner.reason}</Text>
        {state.winner.standings.map((s) => (
          <View key={s.playerId} style={styles.standingRow}>
            <Text style={[styles.body, { color: palette.textLight }]}>{s.name}</Text>
            <Text style={[styles.body, { color: palette.accent }]}>{formatFaNumber(s.netWorth)}</Text>
          </View>
        ))}
        <GoldButton label={t('mobile.common.back')} onPress={() => router.back()} />
      </ModalSheet>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  bigValue: { fontSize: 24, fontWeight: '900', textAlign: 'center' },
  body: { fontSize: 13, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  standingRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }
});
