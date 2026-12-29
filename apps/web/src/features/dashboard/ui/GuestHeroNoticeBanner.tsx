import React from 'react';
import { t } from '@molk/i18n';

interface GuestHeroNoticeBannerProps {
  notice: string;
  onDismiss?: () => void;
}

export const GuestHeroNoticeBanner: React.FC<GuestHeroNoticeBannerProps> = ({
  notice,
  onDismiss
}) => {
  return (
    <div
      data-testid="guest-hero-notice"
      className="tazhib-card"
      style={{
        padding: '12px 16px',
        background: 'rgba(245,158,11,0.12)',
        border: '1px solid rgba(251,191,36,0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12
      }}
    >
      <div style={{ fontSize: 12, color: '#fef3c7', lineHeight: 1.6 }}>
        <strong style={{ color: '#fcd34d' }}>{t('dashboard.guestHeroNotice.label')} </strong>
        {notice}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          style={{
            background: 'transparent',
            border: '1px solid rgba(251,191,36,0.4)',
            color: '#fde68a',
            borderRadius: 8,
            padding: '4px 8px',
            fontSize: 11,
            cursor: 'pointer',
            flexShrink: 0
          }}
        >
          {t('dashboard.guestHeroNotice.dismiss')}
        </button>
      )}
    </div>
  );
};
