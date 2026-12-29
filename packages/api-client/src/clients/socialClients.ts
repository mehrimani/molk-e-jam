import type {
  FriendDto,
  FriendsOverviewResponseDto,
  NotificationsResponseDto,
  PushTokenPlatform,
  PushTokenResponse,
  RajazCatalogResponse,
  UpdateRajazPinsResponse
} from '@molk/contracts';
import type { HttpClient } from '../httpClient.ts';

export function createRajazClient(http: HttpClient) {
  return {
    fetchCatalog: () =>
      http.apiJson<RajazCatalogResponse>('/api/rajaz', {
        fallbackKey: 'rajaz.errors.fetchFailed'
      }),
    updatePins: (verseIds: string[]) =>
      http.apiJson<UpdateRajazPinsResponse>('/api/rajaz/pins', {
        method: 'PUT',
        body: JSON.stringify({ verseIds }),
        fallbackKey: 'rajaz.errors.savePinsFailed'
      })
  };
}

export function createSocialClient(http: HttpClient) {
  return {
    fetchNotifications: (limit = 50) =>
      http.apiJson<NotificationsResponseDto>(
        `/api/notifications?limit=${encodeURIComponent(String(limit))}`,
        { fallbackKey: 'social.errors.fetchNotifications' }
      ),
    markAllNotificationsRead: () =>
      http.apiJson<{ markedCount: number; unreadCount: number }>('/api/notifications/read-all', {
        method: 'POST',
        fallbackKey: 'social.errors.markNotificationsRead'
      }),
    fetchFriends: () =>
      http.apiJson<FriendsOverviewResponseDto>('/api/friends', {
        fallbackKey: 'social.errors.fetchFriends'
      }),
    requestFriendByTag: (playerTag: string) =>
      http.apiJson<{ friendshipId: string; targetDisplayName: string; targetPlayerTag: string }>(
        '/api/friends/request',
        {
          method: 'POST',
          body: JSON.stringify({ playerTag }),
          fallbackKey: 'social.errors.requestFriend'
        }
      ),
    acceptFriendRequest: (friendshipId: string) =>
      http.apiJson<FriendDto>(`/api/friends/${encodeURIComponent(friendshipId)}/accept`, {
        method: 'POST',
        fallbackKey: 'social.errors.acceptFriend'
      }),
    registerPushToken: (token: string, platform: PushTokenPlatform) =>
      http.apiJson<PushTokenResponse>('/api/notifications/push-tokens', {
        method: 'POST',
        body: JSON.stringify({ token, platform }),
        fallbackKey: 'errors.requestFailed'
      }),
    unregisterPushToken: (token: string) =>
      http.apiVoid('/api/notifications/push-tokens/unregister', {
        method: 'POST',
        body: JSON.stringify({ token }),
        fallbackKey: 'errors.requestFailed'
      })
  };
}
