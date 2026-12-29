import React from 'react';
import type { NotificationDto, PlayerProfile } from '@molk/contracts';
import { toFa, type ThemeId } from '@molk/theme';
import { t } from '@molk/i18n';
import { BrandShamsehSvg, NavCrestSvg } from '../shared/ui/TazhibSvgs';
import { NotificationsDropdown } from './NotificationsDropdown';

export interface AppNavbarProps {
  view: 'dashboard' | 'board';
  themeId: ThemeId;
  themeNameFa: string;
  showTreasury: boolean;
  showMarket: boolean;
  profile: PlayerProfile | null;
  assetUrls: Record<string, string>;
  navAvatarKey: string;
  incomingFriendRequestsCount: number;
  notifications: NotificationDto[];
  unreadNotifications: number;
  showNotifications: boolean;
  onChangeView: (view: 'dashboard' | 'board') => void;
  onOpenTreasury: () => void;
  onOpenMarket: () => void;
  onOpenRajazBrowser: () => void;
  onOpenEncyclopedia: () => void;
  onChangeTheme: (theme: ThemeId) => void;
  onOpenFriends: () => void;
  onToggleNotifications: () => void;
  onMarkAllNotificationsRead: () => void;
  onOpenAccountUpgrade: () => void;
}

export const AppNavbar: React.FC<AppNavbarProps> = ({
  view,
  themeId,
  themeNameFa,
  showTreasury,
  showMarket,
  profile,
  assetUrls,
  navAvatarKey,
  incomingFriendRequestsCount,
  notifications,
  unreadNotifications,
  showNotifications,
  onChangeView,
  onOpenTreasury,
  onOpenMarket,
  onOpenRajazBrowser,
  onOpenEncyclopedia,
  onChangeTheme,
  onOpenFriends,
  onToggleNotifications,
  onMarkAllNotificationsRead,
  onOpenAccountUpgrade
}) => {
  return (
    <nav className="tazhib-card tazhib-pill floating-navbar">
      <NavCrestSvg />

      {/* Brand */}
      <div className="nav-brand">
        <div className="nav-brand-circle">
          <BrandShamsehSvg />
        </div>
        <span className="gold-text" style={{ fontSize: 18, fontWeight: 900 }}>
          {t('nav.brandName')}
        </span>
        <span className="nav-subtitle-pill hide-mobile">{themeNameFa}</span>
      </div>

      {/* Nav Tabs */}
      <div className="nav-tabs">
        <button
          type="button"
          onClick={() => onChangeView('dashboard')}
          className={`nav-tab ${view === 'dashboard' ? 'active' : ''}`}
        >
          {t('nav.dashboard')}
        </button>
        <button
          type="button"
          onClick={() => onChangeView('board')}
          className={`nav-tab ${view === 'board' ? 'active' : ''}`}
        >
          {t('nav.board')}
        </button>
        <button
          type="button"
          onClick={onOpenTreasury}
          className={`nav-tab ${showTreasury ? 'active' : ''}`}
        >
          {t('nav.treasury')}
        </button>
        <button
          type="button"
          onClick={onOpenMarket}
          className={`nav-tab ${showMarket ? 'active' : ''}`}
        >
          {t('nav.market')}
        </button>
        <button type="button" onClick={() => onChangeView('dashboard')} className="nav-tab">
          {t('nav.campaign')}
        </button>
        <button
          type="button"
          onClick={onOpenRajazBrowser}
          className="nav-tab"
        >
          {t('nav.rajaz')}
        </button>
        <button type="button" onClick={onOpenEncyclopedia} className="nav-tab">
          {t('nav.encyclopedia')}
        </button>
      </div>

      {/* Right Controls: Live Theme Switcher + Bell + Avatar */}
      <div className="nav-right">
        <div className="theme-switcher" role="group" aria-label={t('nav.themeGroupLabel')}>
          <button
            type="button"
            onClick={() => onChangeTheme('lapis')}
            className={`theme-chip ${themeId === 'lapis' ? 'active' : ''}`}
          >
            <span className="theme-dot" style={{ background: '#1be4d4', boxShadow: '0 0 8px #1be4d4' }} />
            {t('nav.themeLapis')}
          </button>
          <button
            type="button"
            onClick={() => onChangeTheme('atash')}
            className={`theme-chip ${themeId === 'atash' ? 'active' : ''}`}
          >
            <span className="theme-dot" style={{ background: '#ff5638', boxShadow: '0 0 8px #ff5638' }} />
            {t('nav.themeAtash')}
          </button>
        </div>

        <button
          type="button"
          className="btn-ghost-gold hide-mobile"
          onClick={onOpenFriends}
          style={{ padding: '6px 12px', borderRadius: 999, fontSize: 11 }}
        >
          {incomingFriendRequestsCount
            ? t('nav.friendsWithCount', { count: toFa(incomingFriendRequestsCount) })
            : t('nav.friends')}
        </button>

        <NotificationsDropdown
          notifications={notifications}
          unreadCount={unreadNotifications}
          open={showNotifications}
          onToggle={onToggleNotifications}
          onMarkAllRead={onMarkAllNotificationsRead}
        />

        <button
          type="button"
          className="btn-ghost-gold hide-mobile"
          onClick={onOpenAccountUpgrade}
          style={{ padding: '6px 12px', borderRadius: 999, fontSize: 11 }}
        >
          {profile
            ? profile.isGuest
              ? t('nav.guestLinkAccount')
              : t('nav.accountConnected')
            : t('nav.account')}
        </button>

        <div className="avatar-ring" onClick={onOpenAccountUpgrade} style={{ cursor: 'pointer' }}>
          {assetUrls[navAvatarKey] && <img src={assetUrls[navAvatarKey]} alt={t('nav.heroAvatarAlt')} />}
        </div>
      </div>
    </nav>
  );
};
