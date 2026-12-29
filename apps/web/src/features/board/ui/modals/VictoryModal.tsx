import React from 'react';
import type { GameState } from '@molk/contracts';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';
import { NavCrestSvg } from '../../../../shared/ui/TazhibSvgs';

export interface VictoryModalProps {
  winner: NonNullable<GameState['winner']>;
  onNewMatch: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({ winner, onNewMatch }) => {
  return (
    <div className="modal-backdrop">
      <div className="tazhib-card modal-panel" style={{ maxWidth: 520 }}>
        <NavCrestSvg width={116} height={20} />
        <h3 className="gold-text">{t('modals.victory.title')}</h3>
        <p>{winner.reason}</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16, textAlign: 'right' }}>
          {winner.standings.map((s, idx) => (
            <div
              key={s.playerId}
              className="flex-between"
              style={{
                padding: '8px 12px',
                borderRadius: 12,
                background: idx === 0 ? 'var(--accent-glow-faint)' : 'rgba(255,255,255,0.04)',
                border: idx === 0 ? '1px solid var(--gold)' : '1px solid rgba(255,255,255,0.08)'
              }}
            >
              <span style={{ fontSize: 12.5, fontWeight: 800 }}>
                {toFa(idx + 1)}. {s.name.replace(t('board.common.aiSuffix'), '')}
              </span>
              <span style={{ fontSize: 11.5, color: '#fde68a', fontWeight: 800 }}>
                {t('modals.victory.standingStats', {
                  badges: toFa(s.farrahBadges),
                  netWorth: toFa(s.netWorth)
                })}
              </span>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={onNewMatch}
          className="cta-luminous"
          style={{ padding: '10px 24px', borderRadius: 999, fontSize: 12.5 }}
        >
          {t('modals.victory.newMatchButton')}
        </button>
      </div>
    </div>
  );
};
