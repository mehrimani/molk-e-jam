import { useEffect } from 'react';
import { router } from 'expo-router';
import { mobileApi, ASSET_PACK_BASE_URL } from '@/platform/api';
import { syncAssetManifest } from '@/platform/assetCache';
import { syncExpoPushTokenWithBackendAsync } from '@/platform/pushNotifications';
import { useSessionStore } from '@/store/sessionStore';

export function useAuthBootstrap(): void {
  const setProfile = useSessionStore((s) => s.setProfile);
  const setWallet = useSessionStore((s) => s.setWallet);
  const markHydrated = useSessionStore((s) => s.markHydrated);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      void syncAssetManifest(ASSET_PACK_BASE_URL);
      const profile = await mobileApi.auth.ensureGuestSession();
      if (!active) return;

      if (profile) {
        setProfile(profile);
        setWallet({
          userId: profile.userId,
          treasuryGold: profile.treasuryGold,
          farrahGems: profile.farrahGems,
          rowVersion: 0,
          updatedAtUtc: new Date().toISOString()
        });
        if (!profile.startersLocked) {
          router.replace('/(auth)/onboarding');
        }
        void syncExpoPushTokenWithBackendAsync();
      }
      markHydrated();
    }

    void bootstrap();
    return () => {
      active = false;
    };
  }, [markHydrated, setProfile, setWallet]);
}
