import React from 'react';
import type { GameState, PlayerIntent } from '@molk/contracts';
import { HERO_ASSET_KEYS, TOKEN_ASSET_KEYS } from '@molk/assets';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';
import { NavCrestSvg } from '../../../../shared/ui/TazhibSvgs';
import type { TurnCountdownView } from '../../lib/boardLayout';
import { CountdownBar } from './CountdownBar';

export interface DuelResolveModalProps {
  state: GameState;
  activeDuel: NonNullable<GameState['activeDuel']>;
  assetUrls: Record<string, string>;
  countdown: TurnCountdownView;
  onSendIntent: (intent: PlayerIntent) => void;
}

export const DuelResolveModal: React.FC<DuelResolveModalProps> = ({
  state,
  activeDuel,
  assetUrls,
  countdown,
  onSendIntent
}) => {
  const c = state.players.find((p) => p.id === activeDuel.challengerId)!;
  const o = state.players.find((p) => p.id === activeDuel.opponentId)!;
  const cImg = assetUrls[HERO_ASSET_KEYS[c.tokenId]] || assetUrls[TOKEN_ASSET_KEYS[c.tokenId]];
  const oImg = assetUrls[HERO_ASSET_KEYS[o.tokenId]] || assetUrls[TOKEN_ASSET_KEYS[o.tokenId]];
  const stakeLabel =
    activeDuel.stakeType === 'rent_waiver'
      ? t('modals.duelResolve.stakeRentWaiver', { amount: toFa(activeDuel.rentAmount) })
      : t('modals.duelResolve.stakeStandard');

  return (
    <div className="modal-backdrop">
      <div className="tazhib-card modal-panel" style={{ maxWidth: 520 }}>
        <NavCrestSvg width={108} height={18} />
        <CountdownBar countdown={countdown} label={t('modals.duelResolve.countdownLabel')} />
        <h3 className="gold-text">{t('modals.duelResolve.title')}</h3>
        <div style={{ fontSize: 11.5, color: 'var(--accent-glow)', fontWeight: 800, marginBottom: 12 }}>
          {t('modals.duelResolve.stakeLabel', { stake: stakeLabel })}
        </div>

        <div className="duel-arena">
          <div className={`duel-fighter ${activeDuel.challengerRoll > activeDuel.opponentRoll ? 'leading' : ''}`}>
            {cImg && <img src={cImg} alt={c.name} className="duel-avatar" />}
            <div style={{ fontSize: 12, fontWeight: 800, color: '#fff' }}>
              {c.name.replace(t('board.common.aiSuffix'), '')}
            </div>
            <div className="die-3d" style={{ margin: '8px auto 6px' }}>
              {toFa(activeDuel.challengerRoll)}
            </div>
            <div style={{ fontSize: 10, color: c.farrahRerollReady ? '#86efac' : '#94a3b8' }}>
              {activeDuel.challengerRerolled
                ? t('modals.duelResolve.farrahSpent')
                : c.farrahRerollReady
                  ? t('modals.duelResolve.farrahReady')
                  : t('modals.duelResolve.farrahUsed')}
            </div>
            {!c.isAI && c.farrahRerollReady && !activeDuel.challengerRerolled && (
              <button
                type="button"
                className="btn-ghost-gold"
                style={{ marginTop: 8, padding: '6px 12px', borderRadius: 999, fontSize: 11 }}
                onClick={() => onSendIntent({ type: 'DUEL_FARRAH_REROLL', playerId: c.id })}
              >
                {t('modals.duelResolve.useFarrahButton')}
              </button>
            )}
          </div>

          <div className="gold-text" style={{ fontSize: 22, fontWeight: 900, alignSelf: 'center' }}>
            ⚔️
          </div>

          <div className={`duel-fighter ${activeDuel.opponentRoll > activeDuel.challengerRoll ? 'leading' : ''}`}>
            {oImg && <img src={oImg} alt={o.name} className="duel-avatar" />}
            <div style={{ fontSize: 12, fontWeight: 800, color: '#fff' }}>
              {o.name.replace(t('board.common.aiSuffix'), '')}
            </div>
            <div className="die-3d" style={{ margin: '8px auto 6px' }}>
              {toFa(activeDuel.opponentRoll)}
            </div>
            <div style={{ fontSize: 10, color: o.farrahRerollReady ? '#86efac' : '#94a3b8' }}>
              {activeDuel.opponentRerolled
                ? t('modals.duelResolve.farrahSpent')
                : o.farrahRerollReady
                  ? t('modals.duelResolve.farrahReady')
                  : t('modals.duelResolve.farrahUsed')}
            </div>
            {!o.isAI && o.farrahRerollReady && !activeDuel.opponentRerolled && (
              <button
                type="button"
                className="btn-ghost-gold"
                style={{ marginTop: 8, padding: '6px 12px', borderRadius: 999, fontSize: 11 }}
                onClick={() => onSendIntent({ type: 'DUEL_FARRAH_REROLL', playerId: o.id })}
              >
                {t('modals.duelResolve.useFarrahButton')}
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          className="cta-luminous"
          style={{ marginTop: 14, padding: '10px 26px', borderRadius: 999, fontSize: 12.5 }}
          onClick={() => onSendIntent({ type: 'FINALIZE_DUEL' })}
        >
          {t('modals.duelResolve.finalizeButton')}
        </button>
      </div>
    </div>
  );
};
