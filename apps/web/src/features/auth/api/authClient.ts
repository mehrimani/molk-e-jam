import type { AuthTokenResponse, HeroCatalogEntry, PlayerProfile } from '@molk/contracts';
import type { TokenId } from '@molk/game-data';
import { t } from '@molk/i18n';

const STORAGE_KEYS = {
  deviceId: 'molk_device_id',
  accessToken: 'molk_access_token',
  accessExpiresAt: 'molk_access_expires_at',
  refreshToken: 'molk_refresh_token'
} as const;

function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(STORAGE_KEYS.deviceId);
    if (existing) return existing;
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `web-${crypto.randomUUID()}`
        : `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(STORAGE_KEYS.deviceId, created);
    return created;
  } catch {
    return `web-ephemeral-${Date.now()}`;
  }
}

function saveTokens(auth: AuthTokenResponse): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.accessToken, auth.accessToken);
    window.localStorage.setItem(STORAGE_KEYS.accessExpiresAt, auth.accessExpiresAtUtc);
    window.localStorage.setItem(STORAGE_KEYS.refreshToken, auth.refreshToken);
  } catch {
    // ignore storage quota errors
  }
}

function readStoredTokens(): { accessToken: string | null; accessExpiresAt: string | null; refreshToken: string | null } {
  try {
    return {
      accessToken: window.localStorage.getItem(STORAGE_KEYS.accessToken),
      accessExpiresAt: window.localStorage.getItem(STORAGE_KEYS.accessExpiresAt),
      refreshToken: window.localStorage.getItem(STORAGE_KEYS.refreshToken)
    };
  } catch {
    return { accessToken: null, accessExpiresAt: null, refreshToken: null };
  }
}

async function parseErrorMessage(resp: Response, fallback: string): Promise<string> {
  try {
    const data = (await resp.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

export async function loginAsGuest(displayName?: string): Promise<AuthTokenResponse> {
  const deviceId = getOrCreateDeviceId();
  const resp = await fetch('/api/auth/guest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deviceId, displayName })
  });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, t('auth.errors.guestLogin')));
  }
  const auth = (await resp.json()) as AuthTokenResponse;
  saveTokens(auth);
  return auth;
}

export async function refreshSession(): Promise<AuthTokenResponse | null> {
  const { refreshToken } = readStoredTokens();
  if (!refreshToken) return null;

  const resp = await fetch('/api/auth/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken })
  });
  if (!resp.ok) return null;

  const auth = (await resp.json()) as AuthTokenResponse;
  saveTokens(auth);
  return auth;
}

export async function getValidAccessToken(): Promise<string> {
  const { accessToken, accessExpiresAt } = readStoredTokens();
  const expiresMs = accessExpiresAt ? Date.parse(accessExpiresAt) : 0;
  if (accessToken && expiresMs > Date.now() + 60_000) {
    return accessToken;
  }

  const refreshed = await refreshSession();
  if (refreshed) return refreshed.accessToken;

  const guest = await loginAsGuest();
  return guest.accessToken;
}

export async function authedFetch(path: string, init?: RequestInit): Promise<Response> {
  const token = await getValidAccessToken();
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(path, { ...init, headers });
}

export async function fetchHeroes(): Promise<HeroCatalogEntry[]> {
  const resp = await fetch('/api/heroes');
  if (!resp.ok) throw new Error(t('auth.errors.fetchHeroes'));
  return (await resp.json()) as HeroCatalogEntry[];
}

export async function fetchProfile(): Promise<PlayerProfile> {
  const resp = await authedFetch('/api/profile/me');
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, t('auth.errors.fetchProfile')));
  }
  return (await resp.json()) as PlayerProfile;
}

export async function ensureGuestSession(): Promise<PlayerProfile | null> {
  try {
    await getValidAccessToken();
    return await fetchProfile();
  } catch {
    return null;
  }
}

export async function selectStarterHeroes(heroIds: TokenId[]): Promise<PlayerProfile> {
  const resp = await authedFetch('/api/profile/starter-heroes', {
    method: 'POST',
    body: JSON.stringify({ heroIds })
  });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, t('auth.errors.selectStarters')));
  }
  return (await resp.json()) as PlayerProfile;
}

export async function requestOtp(phoneNumber: string): Promise<void> {
  const resp = await fetch('/api/auth/otp/request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phoneNumber })
  });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, t('auth.errors.requestOtp')));
  }
}

export async function verifyOtp(phoneNumber: string, code: string): Promise<PlayerProfile> {
  const resp = await authedFetch('/api/auth/otp/verify', {
    method: 'POST',
    body: JSON.stringify({ phoneNumber, code })
  });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, t('auth.errors.verifyOtpInvalid')));
  }
  const auth = (await resp.json()) as AuthTokenResponse;
  saveTokens(auth);
  return fetchProfile();
}

export async function linkOAuth(provider: 'google' | 'apple', idToken: string): Promise<PlayerProfile> {
  const resp = await authedFetch('/api/auth/link/oauth', {
    method: 'POST',
    body: JSON.stringify({ provider, idToken })
  });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, t('auth.errors.linkOAuth')));
  }
  const auth = (await resp.json()) as AuthTokenResponse;
  saveTokens(auth);
  return fetchProfile();
}
