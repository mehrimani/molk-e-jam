import { ErrorCodes, type AuthTokenResponse } from '@molk/contracts';
import {
  ApiClientError,
  mapStatusToErrorCode,
  type ApiClientConfig,
  type FetchLike
} from './types.ts';

export interface RequestOptions extends RequestInit {
  auth?: boolean;
  fallbackKey?: string;
}

export interface HttpClient {
  readonly baseUrl: string;
  resolveUrl(path: string): string;
  getOrCreateDeviceId(): Promise<string>;
  getValidAccessToken(): Promise<string>;
  saveAuthTokens(auth: AuthTokenResponse): Promise<void>;
  refreshSession(): Promise<AuthTokenResponse | null>;
  loginAsGuest(displayName?: string): Promise<AuthTokenResponse>;
  clearSession(): Promise<void>;
  apiJson<T>(path: string, options?: RequestOptions): Promise<T>;
  apiVoid(path: string, options?: RequestOptions): Promise<void>;
}

const EXPIRY_LEEWAY_MS = 60_000;

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function generateDeviceId(prefix: string): string {
  const randomPart =
    typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${randomPart}`;
}

async function parseApiError(response: Response, fallbackKey: string): Promise<ApiClientError> {
  let errorCode: string = mapStatusToErrorCode(response.status);
  let serverMessage: string | undefined;

  try {
    const body = (await response.json()) as {
      code?: unknown;
      errorCode?: unknown;
      error?: unknown;
      message?: unknown;
    };
    if (typeof body.errorCode === 'string' && body.errorCode.trim()) {
      errorCode = body.errorCode.trim();
    } else if (typeof body.code === 'string' && body.code.trim()) {
      errorCode = body.code.trim();
    }
    if (typeof body.error === 'string' && body.error.trim()) {
      serverMessage = body.error.trim();
    } else if (typeof body.message === 'string' && body.message.trim()) {
      serverMessage = body.message.trim();
    }
  } catch {
    // Non-JSON response body; status-derived errorCode is retained.
  }

  return new ApiClientError({
    status: response.status,
    errorCode,
    fallbackKey,
    serverMessage
  });
}

export function createHttpClient(config: ApiClientConfig): HttpClient {
  const baseUrl = stripTrailingSlash(config.baseUrl);
  const fetchImpl: FetchLike = config.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  const storage = config.tokenStorage;
  const devicePrefix = config.devicePrefix ?? 'app';

  let inflightRefresh: Promise<AuthTokenResponse | null> | null = null;
  let inflightGuestLogin: Promise<AuthTokenResponse> | null = null;

  function resolveUrl(path: string): string {
    if (/^https?:\/\//i.test(path)) return path;
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return `${baseUrl}${normalizedPath}`;
  }

  async function safeFetch(path: string, init: RequestInit, fallbackKey: string): Promise<Response> {
    try {
      return await fetchImpl(resolveUrl(path), init);
    } catch (error) {
      const serverMessage = error instanceof Error ? error.message : undefined;
      throw new ApiClientError({
        status: 0,
        errorCode: ErrorCodes.NetworkError,
        fallbackKey,
        serverMessage
      });
    }
  }

  async function saveAuthTokens(auth: AuthTokenResponse): Promise<void> {
    await storage.setTokens({
      accessToken: auth.accessToken,
      accessExpiresAtUtc: auth.accessExpiresAtUtc,
      refreshToken: auth.refreshToken
    });
  }

  async function getOrCreateDeviceId(): Promise<string> {
    const existing = await storage.getDeviceId();
    if (existing) return existing;
    const created = generateDeviceId(devicePrefix);
    await storage.setDeviceId(created);
    return created;
  }

  async function loginAsGuest(displayName?: string): Promise<AuthTokenResponse> {
    if (inflightGuestLogin) return inflightGuestLogin;
    inflightGuestLogin = (async () => {
      const deviceId = await getOrCreateDeviceId();
      const response = await safeFetch(
        '/api/auth/guest',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ deviceId, displayName })
        },
        'auth.errors.guestLogin'
      );
      if (!response.ok) {
        throw await parseApiError(response, 'auth.errors.guestLogin');
      }
      const auth = (await response.json()) as AuthTokenResponse;
      await saveAuthTokens(auth);
      return auth;
    })().finally(() => {
      inflightGuestLogin = null;
    });
    return inflightGuestLogin;
  }

  async function refreshSession(): Promise<AuthTokenResponse | null> {
    if (inflightRefresh) return inflightRefresh;
    inflightRefresh = (async () => {
      const stored = await storage.getTokens();
      if (!stored?.refreshToken) return null;

      let response: Response;
      try {
        response = await fetchImpl(resolveUrl('/api/auth/refresh'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: stored.refreshToken })
        });
      } catch {
        return null;
      }

      if (!response.ok) return null;
      const auth = (await response.json()) as AuthTokenResponse;
      await saveAuthTokens(auth);
      return auth;
    })().finally(() => {
      inflightRefresh = null;
    });
    return inflightRefresh;
  }

  async function getValidAccessToken(): Promise<string> {
    const stored = await storage.getTokens();
    const expiresMs = stored?.accessExpiresAtUtc ? Date.parse(stored.accessExpiresAtUtc) : 0;
    if (stored?.accessToken && expiresMs > Date.now() + EXPIRY_LEEWAY_MS) {
      return stored.accessToken;
    }

    const refreshed = await refreshSession();
    if (refreshed) return refreshed.accessToken;

    const guest = await loginAsGuest();
    return guest.accessToken;
  }

  async function sendRequest(path: string, options: RequestOptions = {}): Promise<Response> {
    const { auth = true, fallbackKey = 'errors.requestFailed', headers: rawHeaders, ...rest } = options;
    const headers = new Headers(rawHeaders);

    if (rest.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    if (auth) {
      const token = await getValidAccessToken();
      headers.set('Authorization', `Bearer ${token}`);
    }

    const response = await safeFetch(path, { ...rest, headers }, fallbackKey);
    if (!response.ok) {
      throw await parseApiError(response, fallbackKey);
    }
    return response;
  }

  async function apiJson<T>(path: string, options?: RequestOptions): Promise<T> {
    const response = await sendRequest(path, options);
    return (await response.json()) as T;
  }

  async function apiVoid(path: string, options?: RequestOptions): Promise<void> {
    await sendRequest(path, options);
  }

  return {
    baseUrl,
    resolveUrl,
    getOrCreateDeviceId,
    getValidAccessToken,
    saveAuthTokens,
    refreshSession,
    loginAsGuest,
    clearSession: () => storage.clearTokens(),
    apiJson,
    apiVoid
  };
}
