import { ErrorCodes, type KnownErrorCode } from '@molk/contracts';

export interface StoredTokens {
  accessToken: string;
  accessExpiresAtUtc: string;
  refreshToken: string;
}

export interface TokenStorage {
  getDeviceId(): Promise<string | null>;
  setDeviceId(deviceId: string): Promise<void>;
  getTokens(): Promise<StoredTokens | null>;
  setTokens(tokens: StoredTokens): Promise<void>;
  clearTokens(): Promise<void>;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ApiClientConfig {
  baseUrl: string;
  tokenStorage: TokenStorage;
  fetchImpl?: FetchLike;
  devicePrefix?: string;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly errorCode: KnownErrorCode | string;
  readonly fallbackKey: string;
  readonly serverMessage?: string;

  constructor(options: {
    status: number;
    errorCode: KnownErrorCode | string;
    fallbackKey: string;
    serverMessage?: string;
  }) {
    super(options.serverMessage || options.errorCode || options.fallbackKey);
    this.name = 'ApiClientError';
    this.status = options.status;
    this.errorCode = options.errorCode;
    this.fallbackKey = options.fallbackKey;
    this.serverMessage = options.serverMessage;
  }
}

export function mapStatusToErrorCode(status: number): KnownErrorCode {
  if (status === 401) return ErrorCodes.Unauthorized;
  if (status === 404) return ErrorCodes.NotFound;
  if (status === 409) return ErrorCodes.Conflict;
  if (status === 422 || status === 400) return ErrorCodes.ValidationFailed;
  if (status === 429) return ErrorCodes.RateLimited;
  if (status >= 500) return ErrorCodes.ServerError;
  return ErrorCodes.Unknown;
}

export function createInMemoryTokenStorage(): TokenStorage {
  let deviceId: string | null = null;
  let tokens: StoredTokens | null = null;

  return {
    async getDeviceId() {
      return deviceId;
    },
    async setDeviceId(nextDeviceId: string) {
      deviceId = nextDeviceId;
    },
    async getTokens() {
      return tokens;
    },
    async setTokens(nextTokens: StoredTokens) {
      tokens = nextTokens;
    },
    async clearTokens() {
      tokens = null;
    }
  };
}
