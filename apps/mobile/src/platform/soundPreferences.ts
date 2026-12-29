import * as SecureStore from 'expo-secure-store';
import { parsePersistedSoundEnabled, serializeSoundEnabled } from './soundLogic';

const SOUND_ENABLED_KEY = 'molk.soundEnabled';

export async function loadSoundEnabledPreference(): Promise<boolean> {
  try {
    const raw = await SecureStore.getItemAsync(SOUND_ENABLED_KEY);
    return parsePersistedSoundEnabled(raw);
  } catch {
    return true;
  }
}

export async function saveSoundEnabledPreference(enabled: boolean): Promise<void> {
  try {
    await SecureStore.setItemAsync(SOUND_ENABLED_KEY, serializeSoundEnabled(enabled));
  } catch {
    // Non-blocking preference persistence failure
  }
}
