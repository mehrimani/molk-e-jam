import type { PushTokenPlatform } from '@molk/contracts';
export type { PushTokenPlatform };

export interface PushTokenTransport {
  register(token: string, platform: PushTokenPlatform): Promise<boolean>;
  unregister(token: string): Promise<boolean>;
}

const NOOP_TRANSPORT: PushTokenTransport = {
  async register(): Promise<boolean> {
    return false;
  },
  async unregister(): Promise<boolean> {
    return false;
  }
};

let activeTransport: PushTokenTransport | null = null;

/**
 * Registers the backend Push Token transport once server endpoints are ready.
 * Passing null restores the safe no-op default.
 */
export function registerPushTokenTransport(transport: PushTokenTransport | null): void {
  activeTransport = transport;
}

export function hasPushTokenTransport(): boolean {
  return activeTransport !== null;
}

export async function registerDevicePushToken(
  token: string,
  platform: PushTokenPlatform
): Promise<boolean> {
  const normalized = token.trim();
  if (!normalized) return false;
  const transport = activeTransport ?? NOOP_TRANSPORT;
  try {
    return await transport.register(normalized, platform);
  } catch {
    return false;
  }
}

export async function unregisterDevicePushToken(token: string): Promise<boolean> {
  const normalized = token.trim();
  if (!normalized) return false;
  const transport = activeTransport ?? NOOP_TRANSPORT;
  try {
    return await transport.unregister(normalized);
  } catch {
    return false;
  }
}
