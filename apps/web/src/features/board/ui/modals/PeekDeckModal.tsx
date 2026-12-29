import React, { useEffect, useState } from 'react';
import type { GameState, PlayerIntent } from '@molk/contracts';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';
import { NavCrestSvg } from '../../../../shared/ui/TazhibSvgs';

export interface PeekDeckModalProps {
  peekModal: NonNullable<GameState['peekModal']>;
  onSendIntent: (intent: PlayerIntent) => void;
}

export const PeekDeckModal: React.FC<PeekDeckModalProps> = ({ peekModal, onSendIntent }) => {
  const [peekOrder, setPeekOrder] = useState<string[]>(() => peekModal.cards.map((c) => c.id));

  useEffect(() => {
    setPeekOrder(peekModal.cards.map((c) => c.id));
  }, [peekModal]);

  return (
    <div className="modal-backdrop">
      <div className="tazhib-card modal-panel" style={{ maxWidth: 500 }}>
        <NavCrestSvg width={100} height={18} />
        <h3 className="gold-text">
          {t('modals.peekDeck.title', {
            deck:
              peekModal.deckType === 'chance'
                ? t('modals.peekDeck.chanceDeck')
                : t('modals.peekDeck.chestDeck')
          })}
        </h3>
        <p>{t('modals.peekDeck.subtitle')}</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14, textAlign: 'right' }}>
          {peekOrder.map((cid, idx) => {
            const card = peekModal.cards.find((c) => c.id === cid);
            if (!card) return null;
            return (
              <div
                key={cid}
                className="flex-between"
                style={{
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(252,211,77,0.22)'
                }}
              >
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#fde68a' }}>
                    {toFa(idx + 1)}. {card.title}
                  </div>
                  <div style={{ fontSize: 11, color: '#cbd5e1' }}>{card.text}</div>
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    disabled={idx === 0}
                    className="btn-ghost-gold"
                    style={{ padding: '4px 8px', borderRadius: 8, fontSize: 11, opacity: idx === 0 ? 0.35 : 1 }}
                    onClick={() => {
                      const next = [...peekOrder];
                      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                      setPeekOrder(next);
                    }}
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    disabled={idx === peekOrder.length - 1}
                    className="btn-ghost-gold"
                    style={{
                      padding: '4px 8px',
                      borderRadius: 8,
                      fontSize: 11,
                      opacity: idx === peekOrder.length - 1 ? 0.35 : 1
                    }}
                    onClick={() => {
                      const next = [...peekOrder];
                      [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                      setPeekOrder(next);
                    }}
                  >
                    ▼
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          className="cta-luminous"
          style={{ padding: '10px 22px', borderRadius: 999, fontSize: 12 }}
          onClick={() =>
            onSendIntent({
              type: 'REORDER_PEEKED',
              deckType: peekModal.deckType,
              orderedIds: peekOrder
            })
          }
        >
          {t('modals.peekDeck.confirmButton')}
        </button>
      </div>
    </div>
  );
};
