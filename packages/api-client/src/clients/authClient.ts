import type {
  AuthTokenResponse,
  HeroCatalogEntry,
  PlayerProfile,
  TokenId
} from '@molk/contracts';
import type { HttpClient } from '../httpClient.ts';

export function createAuthClient(http: HttpClient) {
  return {
    loginAsGuest: (displayName?: string) => http.loginAsGuest(displayName),
    refreshSession: () => http.refreshSession(),
    getValidAccessToken: () => http.getValidAccessToken(),
    clearSession: () => http.clearSession(),

    fetchHeroes: () =>
      http.apiJson<HeroCatalogEntry[]>('/api/heroes', {
        auth: false,
        fallbackKey: 'auth.errors.fetchHeroes'
      }),

    fetchProfile: () =>
      http.apiJson<PlayerProfile>('/api/profile/me', {
        fallbackKey: 'auth.errors.fetchProfile'
      }),

    async ensureGuestSession(): Promise<PlayerProfile | null> {
      try {
        await http.getValidAccessToken();
        return await http.apiJson<PlayerProfile>('/api/profile/me', {
          fallbackKey: 'auth.errors.fetchProfile'
        });
      } catch {
        return null;
      }
    },

    selectStarterHeroes: (heroIds: TokenId[]) =>
      http.apiJson<PlayerProfile>('/api/profile/starter-heroes', {
        method: 'POST',
        body: JSON.stringify({ heroIds }),
        fallbackKey: 'auth.errors.selectStarters'
      }),

    requestOtp: (phoneNumber: string) =>
      http.apiVoid('/api/auth/otp/request', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ phoneNumber }),
        fallbackKey: 'auth.errors.requestOtp'
      }),

    async verifyOtp(phoneNumber: string, code: string): Promise<PlayerProfile> {
      const auth = await http.apiJson<AuthTokenResponse>('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phoneNumber, code }),
        fallbackKey: 'auth.errors.verifyOtpInvalid'
      });
      await http.saveAuthTokens(auth);
      return http.apiJson<PlayerProfile>('/api/profile/me', {
        fallbackKey: 'auth.errors.fetchProfile'
      });
    },

    async linkOAuth(provider: 'google' | 'apple', idToken: string): Promise<PlayerProfile> {
      const auth = await http.apiJson<AuthTokenResponse>('/api/auth/link/oauth', {
        method: 'POST',
        body: JSON.stringify({ provider, idToken }),
        fallbackKey: 'auth.errors.linkOAuth'
      });
      await http.saveAuthTokens(auth);
      return http.apiJson<PlayerProfile>('/api/profile/me', {
        fallbackKey: 'auth.errors.fetchProfile'
      });
    }
  };
}
