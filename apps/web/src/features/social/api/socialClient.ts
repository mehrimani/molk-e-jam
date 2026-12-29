import type {
  FriendDto,
  FriendsOverviewResponseDto,
  NotificationsResponseDto
} from '@molk/contracts';
import { authedFetch } from '../../auth/api/authClient';
import { t } from '@molk/i18n';

export async function fetchNotifications(limit = 50): Promise<NotificationsResponseDto> {
  const resp = await authedFetch(`/api/notifications?limit=${encodeURIComponent(String(limit))}`);
  if (!resp.ok) {
    throw new Error(t('social.errors.fetchNotifications'));
  }
  return (await resp.json()) as NotificationsResponseDto;
}

export async function markAllNotificationsRead(): Promise<{ markedCount: number; unreadCount: number }> {
  const resp = await authedFetch('/api/notifications/read-all', { method: 'POST' });
  if (!resp.ok) {
    throw new Error(t('social.errors.markNotificationsRead'));
  }
  return (await resp.json()) as { markedCount: number; unreadCount: number };
}

export async function fetchFriends(): Promise<FriendsOverviewResponseDto> {
  const resp = await authedFetch('/api/friends');
  if (!resp.ok) {
    throw new Error(t('social.errors.fetchFriends'));
  }
  return (await resp.json()) as FriendsOverviewResponseDto;
}

export async function requestFriendByTag(playerTag: string): Promise<{ friendshipId: string; targetDisplayName: string; targetPlayerTag: string }> {
  const resp = await authedFetch('/api/friends/request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerTag })
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || t('social.errors.requestFriend'));
  }
  return await resp.json();
}

export async function acceptFriendRequest(friendshipId: string): Promise<FriendDto> {
  const resp = await authedFetch(`/api/friends/${encodeURIComponent(friendshipId)}/accept`, {
    method: 'POST'
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || t('social.errors.acceptFriend'));
  }
  return (await resp.json()) as FriendDto;
}
