import { Audio, type AVPlaybackSource } from 'expo-av';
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

const soundSourceMap = new Map<SoundEffectKey, AVPlaybackSource>();

const BUNDLED_SOUNDS: Record<SoundEffectKey, AVPlaybackSource> = {
  dice: require('../../assets/sounds/dice.wav'),
  coin: require('../../assets/sounds/coin.wav'),
  drum: require('../../assets/sounds/drum.wav'),
  victory: require('../../assets/sounds/victory.wav')
};

export function loadBundledSoundAssets(): void {
  (Object.keys(BUNDLED_SOUNDS) as SoundEffectKey[]).forEach((key) => {
    if (!soundSourceMap.has(key)) {
      soundSourceMap.set(key, BUNDLED_SOUNDS[key]);
    }
  });
}

export function configureSoundMap(entries: Partial<Record<SoundEffectKey, string>>): void {
  (Object.keys(entries) as SoundEffectKey[]).forEach((key) => {
    const uri = entries[key];
    if (uri) soundSourceMap.set(key, { uri });
  });
}

export function hasSoundSource(key: SoundEffectKey): boolean {
  return soundSourceMap.has(key);
}

export async function playSound(key: SoundEffectKey): Promise<void> {
  if (!shouldPlaySound(soundEnabled, key, soundSourceMap.has(key))) return;
  const source = soundSourceMap.get(key);
  if (!source) return;
  try {
    const { sound } = await Audio.Sound.createAsync(source);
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
