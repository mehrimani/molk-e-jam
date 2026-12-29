import React from 'react';
import type { GameState, PlayerIntent } from '@molk/contracts';
import { NavCrestSvg } from '../../../../shared/ui/TazhibSvgs';
import { t } from '@molk/i18n';
import type { TurnCountdownView } from '../../lib/boardLayout';
import { CountdownBar } from './CountdownBar';

export interface CardDrawnModalProps {
  pendingCard: NonNullable<GameState['pendingCard']>;
  assetUrls: Record<string, string>;
  countdown: TurnCountdownView;
  onSendIntent: (intent: PlayerIntent) => void;
}

export const CardDrawnModal: React.FC<CardDrawnModalProps> = ({
  pendingCard,
  assetUrls,
  countdown,
  onSendIntent
}) => {
  const cardBackKey = pendingCard.deckType === 'chance' ? 'card_back_chance' : 'card_back_chest';

  return (
    <div className="modal-backdrop">
      <div className="tazhib-card modal-panel">
        <NavCrestSvg width={100} height={18} />
        <CountdownBar
          countdown={countdown}
          label={
            pendingCard.deckType === 'chance'
              ? t('modals.cardDrawn.chanceCountdownLabel')
              : t('modals.cardDrawn.chestCountdownLabel')
          }
        />
        {assetUrls[cardBackKey] && (
          <img
            src={assetUrls[cardBackKey]}
            alt={t('modals.cardDrawn.cardAlt')}
            style={{
              width: 116,
              height: 170,
              objectFit: 'cover',
              borderRadius: 14,
              border: '2px solid var(--gold)',
              marginBottom: 12
            }}
          />
        )}
        <h3 className="gold-text">{pendingCard.card.title}</h3>
        <p>{pendingCard.card.text}</p>
        <div className="flex-center" style={{ flexWrap: 'wrap' }}>
          {pendingCard.canSwap && (
            <button
              type="button"
              className="btn-ghost-gold"
              style={{ padding: '10px 16px', borderRadius: 999, fontSize: 12 }}
              onClick={() => onSendIntent({ type: 'SIMURGH_SWAP_CARD' })}
            >
              {t('modals.cardDrawn.swapButton')}
            </button>
          )}
          <button
            type="button"
            className="cta-luminous"
            style={{ padding: '10px 22px', borderRadius: 999, fontSize: 12 }}
            onClick={() => onSendIntent({ type: 'RESOLVE_CARD' })}
          >
            {t('modals.cardDrawn.resolveButton')}
          </button>
        </div>
      </div>
    </div>
  );
};
