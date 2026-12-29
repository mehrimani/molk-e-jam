import React from 'react';
import type { NotificationDto } from '@molk/contracts';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';
import { BellSvg } from '../shared/ui/TazhibSvgs';

export interface NotificationsDropdownProps {
  notifications: NotificationDto[];
  unreadCount: number;
  open: boolean;
  onToggle: () => void;
  onMarkAllRead: () => void;
}

export const NotificationsDropdown: React.FC<NotificationsDropdownProps> = ({
  notifications,
  unreadCount,
  open,
  onToggle,
  onMarkAllRead
}) => {
  return (
    <div style={{ position: 'relative' }} className="hide-mobile">
      <button
        type="button"
        className="bell-btn"
        onClick={onToggle}
        aria-label={t('notifications.ariaLabel')}
      >
        <BellSvg />
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: -4,
              right: -4,
              minWidth: 18,
              height: 18,
              borderRadius: 999,
              background: '#ef4444',
              color: '#fff',
              fontSize: 10,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 4px'
            }}
          >
            {toFa(unreadCount)}
          </span>
        )}
      </button>

      {open && (
        <div
          className="tazhib-card"
          style={{
            position: 'absolute',
            top: 'calc(100% + 10px)',
            left: 0,
            width: 320,
            maxHeight: 380,
            overflowY: 'auto',
            padding: 14,
            zIndex: 1100,
            display: 'flex',
            flexDirection: 'column',
            gap: 10
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="gold-text" style={{ fontWeight: 800, fontSize: 13 }}>
              {t('notifications.titleWithCount', { count: toFa(unreadCount) })}
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                className="btn-ghost-gold"
                onClick={onMarkAllRead}
                style={{ padding: '3px 9px', borderRadius: 999, fontSize: 10 }}
              >
                {t('notifications.markAllRead')}
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <div className="muted-sm" style={{ fontSize: 12, textAlign: 'center', padding: '12px 0' }}>
              {t('notifications.empty')}
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                style={{
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: n.isRead ? 'rgba(255,255,255,0.03)' : 'rgba(250,204,21,0.1)',
                  border: `1px solid ${n.isRead ? 'rgba(255,255,255,0.08)' : 'rgba(250,204,21,0.35)'}`
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 12 }}>{n.title}</div>
                <div className="muted-sm" style={{ fontSize: 11, marginTop: 2 }}>
                  {n.body}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
