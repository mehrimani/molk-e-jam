import { create } from 'zustand';
import type {
  PlayerProfile,
  RankedQueueStatusDto,
  TokenId,
  WalletSnapshot
} from '@molk/contracts';
import type { ThemeId } from '@molk/theme';

export interface SessionStoreState {
  profile: PlayerProfile | null;
  wallet: WalletSnapshot | null;
  activeThemeId: ThemeId;
  selectedHeroId: TokenId | null;
  unreadNotifications: number;
  rankedQueue: RankedQueueStatusDto | null;
  quickMatchQueue: RankedQueueStatusDto | null;
  isHydrated: boolean;
  setProfile: (profile: PlayerProfile | null) => void;
  setWallet: (wallet: WalletSnapshot | null) => void;
  setThemeId: (themeId: ThemeId) => void;
  setSelectedHeroId: (heroId: TokenId | null) => void;
  setUnreadNotifications: (count: number) => void;
  setRankedQueue: (status: RankedQueueStatusDto | null) => void;
  setQuickMatchQueue: (status: RankedQueueStatusDto | null) => void;
  markHydrated: () => void;
  reset: () => void;
}

export const useSessionStore = create<SessionStoreState>((set) => ({
  profile: null,
  wallet: null,
  activeThemeId: 'lapis',
  selectedHeroId: null,
  unreadNotifications: 0,
  rankedQueue: null,
  quickMatchQueue: null,
  isHydrated: false,
  setProfile: (profile) =>
    set((state) => ({
      profile,
      selectedHeroId: state.selectedHeroId ?? profile?.starterHeroIds[0] ?? null
    })),
  setWallet: (wallet) => set({ wallet }),
  setThemeId: (activeThemeId) => set({ activeThemeId }),
  setSelectedHeroId: (selectedHeroId) => set({ selectedHeroId }),
  setUnreadNotifications: (unreadNotifications) => set({ unreadNotifications }),
  setRankedQueue: (rankedQueue) => set({ rankedQueue }),
  setQuickMatchQueue: (quickMatchQueue) => set({ quickMatchQueue }),
  markHydrated: () => set({ isHydrated: true }),
  reset: () =>
    set({
      profile: null,
      wallet: null,
      selectedHeroId: null,
      unreadNotifications: 0,
      rankedQueue: null,
      quickMatchQueue: null
    })
}));
