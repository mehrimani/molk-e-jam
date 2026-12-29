import React from 'react';
import type { GameState, PlayerIntent } from '@molk/contracts';
import { currentPlayer } from '@molk/engine';
import type { TurnCountdownView } from '../../lib/boardLayout';
import { AuctionModal } from './AuctionModal';
import { DuelOfferModal } from './DuelOfferModal';
import { DuelResolveModal } from './DuelResolveModal';
import { CardDrawnModal } from './CardDrawnModal';
import { PeekDeckModal } from './PeekDeckModal';
import { TradeAndPactModal } from './TradeAndPactModal';
import { DebtModal } from './DebtModal';
import { VictoryModal } from './VictoryModal';

interface BoardModalsProps {
  state: GameState;
  assetUrls: Record<string, string>;
  countdown: TurnCountdownView;
  showTrade: boolean;
  onCloseTrade: () => void;
  onSendIntent: (intent: PlayerIntent) => void;
  onOpenManage: () => void;
  onNewMatch: () => void;
}

export const BoardModals: React.FC<BoardModalsProps> = ({
  state,
  assetUrls,
  countdown,
  showTrade,
  onCloseTrade,
  onSendIntent,
  onOpenManage,
  onNewMatch
}) => {
  const active = currentPlayer(state);
  const human = state.players.find((p) => !p.isAI || p.botTakeover) || state.players[0];

  return (
    <>
      {state.phase === 'auction' && state.auction && (
        <AuctionModal
          state={state}
          auction={state.auction}
          assetUrls={assetUrls}
          countdown={countdown}
          onSendIntent={onSendIntent}
        />
      )}

      {state.phase === 'duel_offer' && state.pendingDuel && !active.isAI && (
        <DuelOfferModal
          state={state}
          pendingDuel={state.pendingDuel}
          countdown={countdown}
          onSendIntent={onSendIntent}
        />
      )}

      {state.phase === 'duel_resolve' && state.activeDuel && (
        <DuelResolveModal
          state={state}
          activeDuel={state.activeDuel}
          assetUrls={assetUrls}
          countdown={countdown}
          onSendIntent={onSendIntent}
        />
      )}

      {state.phase === 'card_drawn' && state.pendingCard && !active.isAI && (
        <CardDrawnModal
          pendingCard={state.pendingCard}
          assetUrls={assetUrls}
          countdown={countdown}
          onSendIntent={onSendIntent}
        />
      )}

      {state.peekModal && !active.isAI && (
        <PeekDeckModal peekModal={state.peekModal} onSendIntent={onSendIntent} />
      )}

      {showTrade && (
        <TradeAndPactModal
          state={state}
          active={active}
          onClose={onCloseTrade}
          onSendIntent={onSendIntent}
        />
      )}

      {state.phase === 'debt' && state.pendingDebt && state.pendingDebt.debtorId === human.id && !human.isAI && (
        <DebtModal
          human={human}
          pendingDebt={state.pendingDebt}
          onOpenManage={onOpenManage}
          onSendIntent={onSendIntent}
        />
      )}

      {state.phase === 'game_over' && state.winner && (
        <VictoryModal winner={state.winner} onNewMatch={onNewMatch} />
      )}
    </>
  );
};
