import * as SecureStore from 'expo-secure-store';
import type { StoredTokens, TokenStorage } from '@molk/api-client';

const KEYS = {
  deviceId: 'molk.deviceId',
  tokens: 'molk.authTokens'
} as const;

export const secureTokenStorage: TokenStorage = {
  async getDeviceId(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(KEYS.deviceId);
    } catch {
      return null;
    }
  },
  async setDeviceId(deviceId: string): Promise<void> {
    await SecureStore.setItemAsync(KEYS.deviceId, deviceId);
  },
  async getTokens(): Promise<StoredTokens | null> {
    try {
      const raw = await SecureStore.getItemAsync(KEYS.tokens);
      if (!raw) return null;
      return JSON.parse(raw) as StoredTokens;
    } catch {
      return null;
    }
  },
  async setTokens(tokens: StoredTokens): Promise<void> {
    await SecureStore.setItemAsync(KEYS.tokens, JSON.stringify(tokens));
  },
  async clearTokens(): Promise<void> {
    await SecureStore.deleteItemAsync(KEYS.tokens);
  }
};
