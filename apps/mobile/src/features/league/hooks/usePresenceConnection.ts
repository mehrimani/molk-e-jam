import { useCallback, useEffect, useRef } from 'react';
import { router } from 'expo-router';
import { HubConnectionState, type HubConnection } from '@microsoft/signalr';
import { mobileApi } from '@/platform/api';
import { useSessionStore } from '@/store/sessionStore';
import { haptics } from '@/platform/haptics';

export function usePresenceConnection() {
  const connRef = useRef<HubConnection | null>(null);
  const setRankedQueue = useSessionStore((s) => s.setRankedQueue);
  const setQuickMatchQueue = useSessionStore((s) => s.setQuickMatchQueue);
  const setUnreadNotifications = useSessionStore((s) => s.setUnreadNotifications);
  const selectedHeroId = useSessionStore((s) => s.selectedHeroId);

  useEffect(() => {
    const conn = mobileApi.presenceHub.createConnection();
    connRef.current = conn;

    const unbind = mobileApi.presenceHub.bindEvents(conn, {
      onQueueStatusUpdated: (status) => setRankedQueue(status),
      onQuickMatchQueueStatusUpdated: (status) => setQuickMatchQueue(status),
      onMatchFound: (evt) => {
        void haptics.victory();
        setRankedQueue(null);
        setQuickMatchQueue(null);
        router.push(`/match/${evt.roomCode}`);
      },
      onNotificationReceived: (evt) => {
        setUnreadNotifications(evt.unreadCount);
      }
    });

    void mobileApi.presenceHub.ensureConnected(conn).catch(() => undefined);

    return () => {
      unbind();
      void conn.stop().catch(() => undefined);
      connRef.current = null;
    };
  }, [setQuickMatchQueue, setRankedQueue, setUnreadNotifications]);

  const reconnectIfNeeded = useCallback(async () => {
    const conn = connRef.current;
    if (!conn || conn.state !== HubConnectionState.Disconnected) return;
    await mobileApi.presenceHub.ensureConnected(conn).catch(() => undefined);
  }, []);

  const toggleRankedQueue = useCallback(
    async (inQueue: boolean) => {
      const conn = connRef.current;
      if (!conn) return;
      if (inQueue) {
        setRankedQueue(await mobileApi.presenceHub.leaveRankedQueue(conn));
      } else {
        setRankedQueue(await mobileApi.presenceHub.joinRankedQueue(conn, selectedHeroId ?? undefined));
      }
    },
    [selectedHeroId, setRankedQueue]
  );

  const toggleQuickMatchQueue = useCallback(
    async (inQueue: boolean) => {
      const conn = connRef.current;
      if (!conn) return;
      if (inQueue) {
        setQuickMatchQueue(await mobileApi.presenceHub.leaveQuickMatchQueue(conn));
      } else {
        setQuickMatchQueue(
          await mobileApi.presenceHub.joinQuickMatchQueue(conn, selectedHeroId ?? undefined)
        );
      }
    },
    [selectedHeroId, setQuickMatchQueue]
  );

  const sendInvite = useCallback(async (targetUserId: string, roomCode: string) => {
    const conn = connRef.current;
    if (!conn) return;
    await mobileApi.presenceHub.sendMatchInvite(conn, targetUserId, roomCode);
  }, []);

  return { reconnectIfNeeded, toggleRankedQueue, toggleQuickMatchQueue, sendInvite };
}
