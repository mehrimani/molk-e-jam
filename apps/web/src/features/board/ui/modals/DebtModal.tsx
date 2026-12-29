import React from 'react';
import type { GameState, PlayerIntent, PlayerState } from '@molk/contracts';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';

export interface DebtModalProps {
  human: PlayerState;
  pendingDebt: NonNullable<GameState['pendingDebt']>;
  onOpenManage: () => void;
  onSendIntent: (intent: PlayerIntent) => void;
}

export const DebtModal: React.FC<DebtModalProps> = ({
  human,
  pendingDebt,
  onOpenManage,
  onSendIntent
}) => {
  return (
    <div className="modal-backdrop">
      <div className="tazhib-card modal-panel">
        <h3 className="gold-text">{t('modals.debt.title')}</h3>
        <p>
          {t('modals.debt.descPrefix', { reason: pendingDebt.reason })}{' '}
          <strong>{t('modals.debt.descAmount', { amount: toFa(pendingDebt.amount) })}</strong>{' '}
          {t('modals.debt.descSuffix', { balance: toFa(human.money) })}
        </p>
        <div className="flex-center" style={{ flexWrap: 'wrap', gap: 8 }}>
          <button
            type="button"
            className="btn-ghost-gold"
            style={{ padding: '9px 16px', borderRadius: 999, fontSize: 12 }}
            onClick={onOpenManage}
          >
            {t('modals.debt.manageButton')}
          </button>
          <button
            type="button"
            disabled={human.money < pendingDebt.amount}
            className="cta-luminous"
            style={{
              padding: '9px 18px',
              borderRadius: 999,
              fontSize: 12,
              opacity: human.money < pendingDebt.amount ? 0.4 : 1
            }}
            onClick={() => onSendIntent({ type: 'SETTLE_DEBT' })}
          >
            {t('modals.debt.settleButton')}
          </button>
          <button
            type="button"
            className="btn-crimson"
            style={{ padding: '9px 16px', borderRadius: 999, fontSize: 12 }}
            onClick={() => onSendIntent({ type: 'DECLARE_BANKRUPTCY' })}
          >
            {t('modals.debt.bankruptButton')}
          </button>
        </div>
      </div>
    </div>
  );
};
