import React from 'react';
import type { GameState, PlayerIntent } from '@molk/contracts';
import { TILES, TOKENS } from '@molk/game-data';
import { t } from '@molk/i18n';
import { NavCrestSvg } from '../../../../shared/ui/TazhibSvgs';
import type { TurnCountdownView } from '../../lib/boardLayout';
import { CountdownBar } from './CountdownBar';

export interface DuelOfferModalProps {
  state: GameState;
  pendingDuel: NonNullable<GameState['pendingDuel']>;
  countdown: TurnCountdownView;
  onSendIntent: (intent: PlayerIntent) => void;
}

export const DuelOfferModal: React.FC<DuelOfferModalProps> = ({
  state,
  pendingDuel,
  countdown,
  onSendIntent
}) => {
  return (
    <div className="modal-backdrop">
      <div className="tazhib-card modal-panel" style={{ maxWidth: 480 }}>
        <NavCrestSvg width={104} height={18} />
        <CountdownBar countdown={countdown} label={t('modals.duelOffer.countdownLabel')} />
        <h3 className="gold-text">{t('modals.duelOffer.title')}</h3>
        <p>
          {t('modals.duelOffer.descPrefix', { tile: TILES[pendingDuel.tileId]?.name ?? '' })}{' '}
          <strong>{t('modals.duelOffer.stakeGold')}</strong> +{' '}
          <strong>{t('modals.duelOffer.stakeHaftKhan')}</strong>.
        </p>
        <div className="flex-center" style={{ flexWrap: 'wrap', gap: 8 }}>
          {pendingDuel.opponentIds.map((oppId) => {
            const opp = state.players.find((p) => p.id === oppId)!;
            const tok = TOKENS.find((t) => t.id === opp.tokenId);
            return (
              <button
                type="button"
                key={oppId}
                className="btn-crimson"
                style={{ padding: '10px 18px', borderRadius: 999, fontSize: 12 }}
                onClick={() => onSendIntent({ type: 'OFFER_DUEL_DECISION', accept: true, opponentId: oppId })}
              >
                {t('modals.duelOffer.fightButton', {
                  symbol: tok?.symbol ?? '',
                  name: opp.name.replace(t('board.common.aiSuffix'), '')
                })}
              </button>
            );
          })}
          <button
            type="button"
            className="btn-ghost-gold"
            style={{ padding: '10px 16px', borderRadius: 999, fontSize: 12 }}
            onClick={() => onSendIntent({ type: 'OFFER_DUEL_DECISION', accept: false })}
          >
            {t('modals.duelOffer.passButton')}
          </button>
        </div>
      </div>
    </div>
  );
};
