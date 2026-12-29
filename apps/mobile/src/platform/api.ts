import { createMolkApiClient } from '@molk/api-client';
import { secureTokenStorage } from './secureTokenStorage';
import { registerPushTokenTransport, type PushTokenPlatform } from './pushTokenClient';

export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:5000';
export const ASSET_PACK_BASE_URL = `${API_BASE_URL.replace(/\/+$/, '')}/assets/pack`;

export const mobileApi = createMolkApiClient({
  baseUrl: API_BASE_URL,
  tokenStorage: secureTokenStorage,
  devicePrefix: 'mobile'
});

registerPushTokenTransport({
  async register(token: string, platform: PushTokenPlatform): Promise<boolean> {
    const res = await mobileApi.social.registerPushToken(token, platform);
    return res.registered && res.active;
  },
  async unregister(token: string): Promise<boolean> {
    await mobileApi.social.unregisterPushToken(token);
    return true;
  }
});
