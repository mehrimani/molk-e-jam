import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { HubConnectionState, type HubConnection } from '@microsoft/signalr';
import { createGame, dispatchIntent, stepAI } from '@molk/engine';
import type { PlayerIntent, RajazKind } from '@molk/contracts';
import { GamePhases, MatchTimers } from '@molk/contracts';
import { mobileApi } from '@/platform/api';
import { playGameplayCue } from '@/platform/sound';
import { selectCueForIntent } from '@/platform/soundLogic';
import { useActiveRoomStore } from '@/store/activeRoomStore';
import { useSessionStore } from '@/store/sessionStore';
import { isRajazSenderMuted } from '@/features/rajaz/lib/rajazCooldown';
import { mapErrorToMessage } from '@/shared/lib/errorMapper';

export type MatchConnectionState =
  | 'offline'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected';

function createOfflinePracticeGame(playerName: string, tokenId: string) {
  return createGame({
    mode: 'advanced',
    players: [
      { id: 'local-human', name: playerName, tokenId: tokenId as 'rakhsh', isAI: false },
      { id: 'ai-1', name: 'AI-1', tokenId: 'bazuband', isAI: true, aiDifficulty: 'normal' },
      { id: 'ai-2', name: 'AI-2', tokenId: 'taj', isAI: true, aiDifficulty: 'normal' },
      { id: 'ai-3', name: 'AI-3', tokenId: 'siavash', isAI: true, aiDifficulty: 'normal' }
    ]
  });
}

export function useMatchSession(roomCode: string, spectatorRequested: boolean) {
  const isOffline = roomCode === 'offline';
  const profile = useSessionStore((s) => s.profile);
  const selectedHeroId = useSessionStore((s) => s.selectedHeroId);

  const setRoom = useActiveRoomStore((s) => s.setRoom);
  const setGameState = useActiveRoomStore((s) => s.setGameState);
  const setTurnTimer = useActiveRoomStore((s) => s.setTurnTimer);
  const setBotTakeoverActive = useActiveRoomStore((s) => s.setBotTakeoverActive);
  const setMatchSummary = useActiveRoomStore((s) => s.setMatchSummary);
  const setLatestRajaz = useActiveRoomStore((s) => s.setLatestRajaz);
  const leaveRoom = useActiveRoomStore((s) => s.leaveRoom);
  const gameState = useActiveRoomStore((s) => s.gameState);
  const myPlayerId = useActiveRoomStore((s) => s.myPlayerId);

  const connRef = useRef<HubConnection | null>(null);
  const [connecting, setConnecting] = useState(!isOffline);
  const [connectionState, setConnectionState] = useState<MatchConnectionState>(
    isOffline ? 'offline' : 'connecting'
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const heroId = selectedHeroId ?? profile?.starterHeroIds[0] ?? 'rakhsh';
    const playerName = profile?.displayName ?? 'Hero';

    if (isOffline) {
      setRoom({ roomCode: 'offline', myPlayerId: 'local-human', isOffline: true });
      setGameState(createOfflinePracticeGame(playerName, heroId));
      setConnecting(false);
      setConnectionState('offline');
      return () => leaveRoom();
    }

    let disposed = false;
    const conn = mobileApi.gameHub.createConnection();
    connRef.current = conn;
    setConnecting(true);
    setConnectionState('connecting');

    const unbind = mobileApi.gameHub.bindEvents(conn, {
      onStateUpdated: (next) => {
        if (disposed) return;
        setGameState(next);
      },
      onTurnTimerStarted: (evt) => {
        if (disposed) return;
        setTurnTimer(evt);
      },
      onBotTakeoverActivated: (evt) => {
        if (disposed) return;
        if (evt.playerId === useActiveRoomStore.getState().myPlayerId) {
          setBotTakeoverActive(true);
        }
      },
      onMatchSummaryReady: (summary) => {
        if (disposed) return;
        playGameplayCue({ sound: 'victory', haptic: 'victory' });
        setMatchSummary(summary);
      },
      onRajazBroadcast: (evt) => {
        if (disposed) return;
        const muted = useActiveRoomStore.getState().mutedPlayerIds;
        if (!isRajazSenderMuted(evt.senderPlayerId, muted)) {
          setLatestRajaz(evt);
        }
      }
    });

    async function syncRoom(isReconnect: boolean) {
      if (isReconnect) {
        setConnectionState('reconnecting');
      }
      try {
        if (spectatorRequested) {
          const spec = await mobileApi.gameHub.joinAsSpectator(conn, roomCode);
          if (disposed) return;
          if (!isReconnect) {
            setRoom({
              roomCode,
              myPlayerId: '',
              isOffline: false,
              isSpectator: true,
              spectatorDelaySeconds: spec.delaySeconds ?? MatchTimers.SpectatorDelaySeconds
            });
          }
          if (spec.state) setGameState(spec.state);
        } else {
          const joined = await mobileApi.gameHub.joinRoom(conn, roomCode, playerName, heroId);
          if (disposed) return;
          if (!isReconnect) {
            setRoom({ roomCode, myPlayerId: joined.playerId, isOffline: false });
          }
          if (joined.state) {
            setGameState(joined.state);
            const me = joined.state.players.find((p) => p.id === joined.playerId);
            setBotTakeoverActive(Boolean(me?.botTakeover));
          }
        }
        setErrorMsg(null);
        setConnectionState('connected');
      } catch (err) {
        if (disposed) return;
        const hasState = Boolean(useActiveRoomStore.getState().gameState);
        if (!isReconnect || !hasState) {
          setErrorMsg(mapErrorToMessage(err, 'errors.requestFailed'));
        }
        setConnectionState('disconnected');
      } finally {
        if (!disposed) {
          setConnecting(false);
        }
      }
    }

    conn.onreconnecting(() => {
      if (!disposed) setConnectionState('reconnecting');
    });

    conn.onreconnected(() => {
      if (!disposed) void syncRoom(true);
    });

    conn.onclose(() => {
      if (!disposed) setConnectionState('disconnected');
    });

    void syncRoom(false);

    const appSub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || disposed) return;
      if (conn.state === HubConnectionState.Reconnecting) {
        setConnectionState('reconnecting');
      } else if (conn.state === HubConnectionState.Disconnected) {
        void syncRoom(true);
      }
    });

    return () => {
      disposed = true;
      appSub.remove();
      unbind();
      if (spectatorRequested) {
        void mobileApi.gameHub.leaveSpectator(conn, roomCode).catch(() => undefined);
      }
      void conn.stop().catch(() => undefined);
      connRef.current = null;
      leaveRoom();
    };
  }, [
    isOffline,
    leaveRoom,
    profile?.displayName,
    profile?.starterHeroIds,
    roomCode,
    selectedHeroId,
    setBotTakeoverActive,
    setGameState,
    setLatestRajaz,
    setMatchSummary,
    setRoom,
    setTurnTimer,
    spectatorRequested
  ]);

  // Step offline AI turns automatically so practice play feels responsive.
  useEffect(() => {
    if (!isOffline || !gameState || gameState.phase === GamePhases.GameOver) return;
    const active = gameState.players[gameState.currentPlayerIndex];
    if (!active?.isAI) return;

    const timer = setTimeout(() => {
      const next = structuredClone(gameState);
      if (stepAI(next)) {
        setGameState(next);
      }
    }, 550);

    return () => clearTimeout(timer);
  }, [gameState, isOffline, setGameState]);

  const sendIntent = useCallback(
    async (intent: PlayerIntent) => {
      playGameplayCue(selectCueForIntent(intent));

      if (isOffline) {
        const current = useActiveRoomStore.getState().gameState;
        if (!current) return;
        const cloned = structuredClone(current);
        dispatchIntent(cloned, intent);
        if (current.phase !== GamePhases.GameOver && cloned.phase === GamePhases.GameOver) {
          playGameplayCue({ sound: 'victory', haptic: 'victory' });
        }
        setGameState(cloned);
        return;
      }

      const conn = connRef.current;
      if (!conn) return;
      await mobileApi.gameHub.sendIntent(conn, roomCode, intent);
    },
    [isOffline, roomCode, setGameState]
  );

  const reclaimControl = useCallback(async () => {
    const conn = connRef.current;
    if (!conn || isOffline) return;
    await mobileApi.gameHub.reclaimControl(conn, roomCode);
    setBotTakeoverActive(false);
  }, [isOffline, roomCode, setBotTakeoverActive]);

  const sendRajaz = useCallback(
    async (kind: RajazKind, itemId: string) => {
      const conn = connRef.current;
      if (!conn || isOffline) return;
      await mobileApi.gameHub.sendRajaz(conn, roomCode, kind, itemId);
    },
    [isOffline, roomCode]
  );

  return {
    connecting,
    connectionState,
    reconnecting: connectionState === 'reconnecting',
    errorMsg,
    isOffline,
    myPlayerId,
    sendIntent,
    reclaimControl,
    sendRajaz
  };
}
