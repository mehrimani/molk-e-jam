import { Audio } from 'expo-av';
import { haptics } from './haptics';
import {
  dispatchGameplayCue,
  shouldPlaySound,
  type GameplayCue,
  type SoundEffectKey
} from './soundLogic';

export type { SoundEffectKey };

let soundEnabled = true;

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

/**
 * Lightweight audio cue dispatcher. Remote or bundled audio files can be bound via configureSoundMap.
 */
const soundUriMap = new Map<SoundEffectKey, string>();

export function configureSoundMap(entries: Partial<Record<SoundEffectKey, string>>): void {
  (Object.keys(entries) as SoundEffectKey[]).forEach((key) => {
    const uri = entries[key];
    if (uri) soundUriMap.set(key, uri);
  });
}

export function hasSoundSource(key: SoundEffectKey): boolean {
  return soundUriMap.has(key);
}

export async function playSound(key: SoundEffectKey): Promise<void> {
  if (!shouldPlaySound(soundEnabled, key, soundUriMap.has(key))) return;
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

export function playGameplayCue(cue: GameplayCue): void {
  dispatchGameplayCue(cue, {
    soundEnabled,
    hasSource: hasSoundSource,
    playSound: (key) => {
      void playSound(key);
    },
    triggerHaptic: (key) => {
      void haptics[key]();
    }
  });
}
