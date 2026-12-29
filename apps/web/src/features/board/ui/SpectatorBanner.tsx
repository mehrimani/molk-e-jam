import React from 'react';
import { t } from '@molk/i18n';

export interface SpectatorBannerProps {
  spectatorRoomCode?: string | null;
  onLeaveSpectator?: () => void;
}

export const SpectatorBanner: React.FC<SpectatorBannerProps> = ({
  spectatorRoomCode = null,
  onLeaveSpectator
}) => {
  return (
    <div
      className="tazhib-card"
      style={{
        marginBottom: 14,
        padding: '10px 16px',
        borderRadius: 14,
        border: '1px solid rgba(56, 189, 248, 0.5)',
        background: 'rgba(14, 116, 144, 0.22)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: 18 }}>👁️</span>
        <div>
          <div style={{ fontWeight: 800, fontSize: 13, color: '#7dd3fc' }}>
            {spectatorRoomCode
              ? t('board.spectator.titleWithRoom', { code: spectatorRoomCode })
              : t('board.spectator.title')}
          </div>
          <div className="muted-sm" style={{ fontSize: 11 }}>
            {t('board.spectator.subtitle')}
          </div>
        </div>
      </div>
      {onLeaveSpectator && (
        <button
          type="button"
          className="btn-ghost-gold"
          onClick={onLeaveSpectator}
          style={{ padding: '6px 14px', borderRadius: 999, fontSize: 11 }}
        >
          {t('board.spectator.leaveButton')}
        </button>
      )}
    </div>
  );
};
