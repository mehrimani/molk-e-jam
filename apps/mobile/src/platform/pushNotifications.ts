import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  registerDevicePushToken,
  unregisterDevicePushToken,
  type PushTokenPlatform
} from './pushTokenClient';

export {
  hasPushTokenTransport,
  registerDevicePushToken,
  registerPushTokenTransport,
  unregisterDevicePushToken,
  type PushTokenPlatform,
  type PushTokenTransport
} from './pushTokenClient';

function resolveCurrentPushPlatform(): PushTokenPlatform {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  return 'web';
}

export async function syncDevicePushTokenAsync(token: string): Promise<boolean> {
  return registerDevicePushToken(token, resolveCurrentPushPlatform());
}

export async function clearDevicePushTokenAsync(token: string): Promise<boolean> {
  return unregisterDevicePushToken(token);
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true
  })
});

export async function requestPushPermissionAsync(): Promise<boolean> {
  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return true;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

export async function scheduleChestReadyNotification(options: {
  chestId: string;
  title: string;
  body: string;
  secondsFromNow: number;
}): Promise<string | null> {
  if (options.secondsFromNow <= 0) return null;
  try {
    const trigger: Notifications.TimeIntervalTriggerInput = {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: Math.max(1, Math.floor(options.secondsFromNow)),
      repeats: false
    };
    return await Notifications.scheduleNotificationAsync({
      identifier: `chest-ready-${options.chestId}`,
      content: { title: options.title, body: options.body, sound: Platform.OS === 'ios' ? 'default' : undefined },
      trigger
    });
  } catch {
    return null;
  }
}

export async function cancelChestNotification(chestId: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(`chest-ready-${chestId}`).catch(() => undefined);
}
