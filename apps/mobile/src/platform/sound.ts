import { Audio } from 'expo-av';

export type SoundEffectKey = 'dice' | 'coin' | 'drum' | 'victory';

let soundEnabled = true;

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

/**
 * Lightweight audio cue dispatcher. Remote audio pack files can be bound via configureSoundMap.
 */
const soundUriMap = new Map<SoundEffectKey, string>();

export function configureSoundMap(entries: Partial<Record<SoundEffectKey, string>>): void {
  (Object.keys(entries) as SoundEffectKey[]).forEach((key) => {
    const uri = entries[key];
    if (uri) soundUriMap.set(key, uri);
  });
}

export async function playSound(key: SoundEffectKey): Promise<void> {
  if (!soundEnabled) return;
  const uri = soundUriMap.get(key);
  if (!uri) return;
  try {
    const { sound } = await Audio.Sound.createAsync({ uri });
    sound.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) {
        sound.unloadAsync().catch(() => undefined);
      }
    });
    await sound.playAsync();
  } catch {
    // Non-blocking sound playback failure
  }
}
