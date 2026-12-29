import { create } from 'zustand';
import type {
  GameState,
  MatchSummaryDto,
  RajazBroadcastEvent,
  TurnTimerEvent
} from '@molk/contracts';

export interface ActiveRoomStoreState {
  roomCode: string | null;
  myPlayerId: string | null;
  isOffline: boolean;
  isSpectator: boolean;
  spectatorDelaySeconds: number;
  botTakeoverActive: boolean;
  gameState: GameState | null;
  turnTimer: TurnTimerEvent | null;
  matchSummary: MatchSummaryDto | null;
  latestRajaz: RajazBroadcastEvent | null;
  mutedPlayerIds: string[];
  setRoom: (room: {
    roomCode: string;
    myPlayerId: string;
    isOffline: boolean;
    isSpectator?: boolean;
    spectatorDelaySeconds?: number;
  }) => void;
  setGameState: (state: GameState | null) => void;
  setTurnTimer: (timer: TurnTimerEvent | null) => void;
  setBotTakeoverActive: (active: boolean) => void;
  setMatchSummary: (summary: MatchSummaryDto | null) => void;
  setLatestRajaz: (evt: RajazBroadcastEvent | null) => void;
  toggleMutePlayer: (playerId: string) => void;
  leaveRoom: () => void;
}

export const useActiveRoomStore = create<ActiveRoomStoreState>((set) => ({
  roomCode: null,
  myPlayerId: null,
  isOffline: false,
  isSpectator: false,
  spectatorDelaySeconds: 0,
  botTakeoverActive: false,
  gameState: null,
  turnTimer: null,
  matchSummary: null,
  latestRajaz: null,
  mutedPlayerIds: [],
  setRoom: (room) =>
    set({
      roomCode: room.roomCode,
      myPlayerId: room.myPlayerId,
      isOffline: room.isOffline,
      isSpectator: room.isSpectator ?? false,
      spectatorDelaySeconds: room.spectatorDelaySeconds ?? 0,
      botTakeoverActive: false,
      matchSummary: null
    }),
  setGameState: (gameState) => set({ gameState }),
  setTurnTimer: (turnTimer) => set({ turnTimer }),
  setBotTakeoverActive: (botTakeoverActive) => set({ botTakeoverActive }),
  setMatchSummary: (matchSummary) => set({ matchSummary }),
  setLatestRajaz: (latestRajaz) => set({ latestRajaz }),
  toggleMutePlayer: (playerId) =>
    set((state) => ({
      mutedPlayerIds: state.mutedPlayerIds.includes(playerId)
        ? state.mutedPlayerIds.filter((id) => id !== playerId)
        : [...state.mutedPlayerIds, playerId]
    })),
  leaveRoom: () =>
    set({
      roomCode: null,
      myPlayerId: null,
      isOffline: false,
      isSpectator: false,
      spectatorDelaySeconds: 0,
      botTakeoverActive: false,
      gameState: null,
      turnTimer: null,
      matchSummary: null,
      latestRajaz: null
    })
}));
