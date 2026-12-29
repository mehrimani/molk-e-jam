import React from 'react';
import type { PlayerIntent } from '@molk/contracts';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';

interface DeckStackButtonsProps {
  chanceCount: number;
  chestCount: number;
  canPeekDecks: boolean;
  onSendIntent: (intent: PlayerIntent) => void;
}

export const DeckStackButtons: React.FC<DeckStackButtonsProps> = ({
  chanceCount,
  chestCount,
  canPeekDecks,
  onSendIntent
}) => (
  <div className="flex-center" style={{ gap: 10, flexWrap: 'wrap' }}>
    <button
      type="button"
      disabled={!canPeekDecks}
      onClick={() => onSendIntent({ type: 'PEEK_CARDS', deckType: 'chance' })}
      className="deck-pill deck-chance"
      title={canPeekDecks ? t('board.center.chancePeekTitle') : t('board.center.chanceDeckTitle')}
    >
      {t('board.center.chanceDeckPill', { count: toFa(chanceCount) })}
    </button>
    <button
      type="button"
      disabled={!canPeekDecks}
      onClick={() => onSendIntent({ type: 'PEEK_CARDS', deckType: 'chest' })}
      className="deck-pill deck-chest"
      title={canPeekDecks ? t('board.center.chestPeekTitle') : t('board.center.chestDeckTitle')}
    >
      {t('board.center.chestDeckPill', { count: toFa(chestCount) })}
    </button>
  </div>
);
