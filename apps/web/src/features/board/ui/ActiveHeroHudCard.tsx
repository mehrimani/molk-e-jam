import React from 'react';
import type { PlayerState } from '@molk/contracts';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';

export interface ActiveHeroHudCardProps {
  active: PlayerState;
  human: PlayerState;
  humanHeroImg?: string;
  onOpenManage: () => void;
  onOpenTrade: () => void;
  onNewMatch: () => void;
  onReclaimControl?: () => void;
}

export const ActiveHeroHudCard: React.FC<ActiveHeroHudCardProps> = ({
  active,
  human,
  humanHeroImg,
  onOpenManage,
  onOpenTrade,
  onNewMatch,
  onReclaimControl
}) => {
  return (
    <div className="tazhib-card" style={{ padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div className="relic-slot" style={{ width: 64, height: 64 }}>
          {humanHeroImg && <img src={humanHeroImg} alt={human.name} />}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 10, color: 'var(--accent-glow)', fontWeight: 700 }}>
            {active.id === human.id
              ? t('board.hud.yourTurn')
              : t('board.hud.turnLabel', { name: active.name.replace(t('board.common.aiSuffix'), '') })}
          </div>
          <div
            className="gold-text"
            style={{
              fontSize: 18,
              fontWeight: 900,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
          >
            {human.name.replace(t('board.common.youSuffix'), '')}
          </div>
          <div style={{ fontSize: 12, fontWeight: 800, color: '#fde68a', marginTop: 2 }}>
            {t('board.hud.money', { amount: toFa(human.money) })}
          </div>
        </div>
      </div>

      <div
        style={{
          marginTop: 14,
          paddingTop: 12,
          borderTop: '1px solid rgba(252,211,77,0.16)',
          display: 'flex',
          flexDirection: 'column',
          gap: 10
        }}
      >
        <div className="flex-between" style={{ fontSize: 12 }}>
          <span style={{ color: '#cbd5e1' }}>{t('board.hud.farrahBadges')}</span>
          <div style={{ display: 'flex', gap: 6 }}>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                style={{
                  width: 15,
                  height: 15,
                  borderRadius: '50%',
                  background: i < human.farrahBadges ? 'var(--accent-glow)' : 'rgba(255,255,255,0.1)',
                  border: i < human.farrahBadges ? 'none' : '1px solid rgba(255,255,255,0.25)',
                  boxShadow: i < human.farrahBadges ? '0 0 10px var(--accent-glow)' : 'none'
                }}
              />
            ))}
          </div>
        </div>

        <div className="flex-between" style={{ fontSize: 11.5 }}>
          <span style={{ color: '#cbd5e1' }}>{t('board.hud.farrahToken')}</span>
          <span
            style={{
              padding: '2px 8px',
              borderRadius: 999,
              fontSize: 10.5,
              fontWeight: 800,
              background: human.farrahRerollReady ? 'rgba(34,197,94,0.18)' : 'rgba(148,163,184,0.15)',
              color: human.farrahRerollReady ? '#86efac' : '#94a3b8'
            }}
          >
            {human.farrahRerollReady ? t('board.hud.farrahReady') : t('board.hud.farrahUsed')}
          </span>
        </div>

        <div>
          <div className="flex-between" style={{ fontSize: 11, marginBottom: 4 }}>
            <span style={{ color: '#cbd5e1' }}>{t('board.hud.haftKhanProgress')}</span>
            <span style={{ color: '#fcd34d', fontWeight: 700 }}>
              {t('board.hud.haftKhanLevel', { current: toFa(Math.max(1, human.haftKhan)) })}
            </span>
          </div>
          <div className="bar-track">
            <div
              className="bar-fill-luminous"
              style={{
                width: `${Math.min(100, Math.max(14, (Math.max(1, human.haftKhan) / 7) * 100))}%`,
                boxShadow: 'none'
              }}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 4 }}>
          <button
            type="button"
            onClick={onOpenManage}
            className="cta-luminous"
            style={{ padding: '8px 10px', borderRadius: 12, fontSize: 11 }}
          >
            {t('board.hud.manageButton')}
          </button>
          <button
            type="button"
            onClick={onOpenTrade}
            className="btn-ghost-gold"
            style={{ padding: '8px 10px', borderRadius: 12, fontSize: 11 }}
          >
            {t('board.hud.tradeButton')}
          </button>
        </div>

        <button
          type="button"
          onClick={onNewMatch}
          className="btn-ghost-gold"
          style={{ width: '100%', padding: '7px 12px', borderRadius: 12, fontSize: 11 }}
        >
          {t('board.hud.newMatchButton')}
        </button>

        {human.botTakeover && onReclaimControl && (
          <button
            type="button"
            onClick={onReclaimControl}
            className="cta-luminous"
            style={{ width: '100%', padding: '8px 10px', borderRadius: 12, fontSize: 11 }}
          >
            {t('board.hud.reclaimControlButton')}
          </button>
        )}
      </div>
    </div>
  );
};
