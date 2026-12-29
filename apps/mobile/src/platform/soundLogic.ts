import type { PlayerIntent } from '@molk/contracts';

export type SoundEffectKey = 'dice' | 'coin' | 'drum' | 'victory';

export type HapticCueKey =
  | 'light'
  | 'medium'
  | 'heavy'
  | 'diceRoll'
  | 'duelClash'
  | 'victory'
  | 'error';

export interface GameplayCue {
  sound: SoundEffectKey | null;
  haptic: HapticCueKey;
}

export interface GameplayCueDispatcher {
  soundEnabled: boolean;
  hasSource: (key: SoundEffectKey) => boolean;
  playSound: (key: SoundEffectKey) => void;
  triggerHaptic: (key: HapticCueKey) => void;
}

export function selectCueForIntent(intent: PlayerIntent): GameplayCue {
  switch (intent.type) {
    case 'START_ROLL':
    case 'USE_FARRAH_REROLL':
    case 'USE_RAKHSH_SHIFT':
      return { sound: 'dice', haptic: 'diceRoll' };
    case 'OFFER_DUEL_DECISION':
      return intent.accept
        ? { sound: 'drum', haptic: 'duelClash' }
        : { sound: null, haptic: 'light' };
    case 'DUEL_FARRAH_REROLL':
    case 'FINALIZE_DUEL':
      return { sound: 'drum', haptic: 'duelClash' };
    case 'RESOLVE_RENT':
      return intent.choice === 'duel_rent'
        ? { sound: 'drum', haptic: 'duelClash' }
        : { sound: 'coin', haptic: 'medium' };
    case 'LEAVE_JAIL':
      return intent.method === 'pay'
        ? { sound: 'coin', haptic: 'light' }
        : { sound: null, haptic: 'light' };
    case 'BUY_PROPERTY':
    case 'PLACE_BID':
    case 'BUILD':
    case 'SELL_BUILDING':
    case 'TOGGLE_MORTGAGE':
    case 'SETTLE_DEBT':
    case 'TRADE':
    case 'BREAK_PACT':
      return { sound: 'coin', haptic: 'medium' };
    default:
      return { sound: null, haptic: 'light' };
  }
}

export function shouldPlaySound(
  enabled: boolean,
  key: SoundEffectKey | null,
  hasSource: boolean
): boolean {
  return enabled && key !== null && hasSource;
}

export function parsePersistedSoundEnabled(raw: string | null): boolean {
  if (raw === 'false' || raw === '0') return false;
  return true;
}

export function serializeSoundEnabled(enabled: boolean): string {
  return enabled ? 'true' : 'false';
}

export function dispatchGameplayCue(cue: GameplayCue, dispatcher: GameplayCueDispatcher): void {
  dispatcher.triggerHaptic(cue.haptic);
  if (cue.sound && shouldPlaySound(dispatcher.soundEnabled, cue.sound, dispatcher.hasSource(cue.sound))) {
    dispatcher.playSound(cue.sound);
  }
}
