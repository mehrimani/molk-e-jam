import test from 'node:test';
import assert from 'node:assert/strict';
import { FONT_FAMILY, resolveFontFamily } from '../src/shared/theme/fonts.ts';
import {
  dispatchGameplayCue,
  parsePersistedSoundEnabled,
  selectCueForIntent,
  serializeSoundEnabled,
  shouldPlaySound
} from '../src/platform/soundLogic.ts';

test('resolveFontFamily returns Vazirmatn family for each weight when loaded and undefined when not loaded', () => {
  assert.equal(resolveFontFamily('400', true), FONT_FAMILY.regular);
  assert.equal(resolveFontFamily('normal', true), FONT_FAMILY.regular);
  assert.equal(resolveFontFamily('500', true), FONT_FAMILY.medium);
  assert.equal(resolveFontFamily('600', true), FONT_FAMILY.semiBold);
  assert.equal(resolveFontFamily('700', true), FONT_FAMILY.bold);
  assert.equal(resolveFontFamily('bold', true), FONT_FAMILY.bold);
  assert.equal(resolveFontFamily('800', true), FONT_FAMILY.extraBold);
  assert.equal(resolveFontFamily('900', true), FONT_FAMILY.black);

  assert.equal(resolveFontFamily('700', false), undefined);
  assert.equal(resolveFontFamily('900', false), undefined);
  assert.equal(resolveFontFamily(undefined, false), undefined);
  assert.equal(resolveFontFamily(undefined, true), FONT_FAMILY.regular);
});

test('selectCueForIntent maps dice, coin, duel clash drum, and fallback gameplay intents', () => {
  assert.deepEqual(selectCueForIntent({ type: 'START_ROLL' }), { sound: 'dice', haptic: 'diceRoll' });
  assert.deepEqual(selectCueForIntent({ type: 'USE_FARRAH_REROLL', dieIndex: 0 }), { sound: 'dice', haptic: 'diceRoll' });
  assert.deepEqual(selectCueForIntent({ type: 'USE_RAKHSH_SHIFT', delta: 1 }), { sound: 'dice', haptic: 'diceRoll' });

  assert.deepEqual(selectCueForIntent({ type: 'BUY_PROPERTY' }), { sound: 'coin', haptic: 'medium' });
  assert.deepEqual(selectCueForIntent({ type: 'PLACE_BID', playerId: 'p1', amount: 120 }), { sound: 'coin', haptic: 'medium' });
  assert.deepEqual(selectCueForIntent({ type: 'BUILD', tileId: 1 }), { sound: 'coin', haptic: 'medium' });
  assert.deepEqual(selectCueForIntent({ type: 'SELL_BUILDING', tileId: 1 }), { sound: 'coin', haptic: 'medium' });
  assert.deepEqual(selectCueForIntent({ type: 'TOGGLE_MORTGAGE', tileId: 1 }), { sound: 'coin', haptic: 'medium' });
  assert.deepEqual(selectCueForIntent({ type: 'SETTLE_DEBT' }), { sound: 'coin', haptic: 'medium' });
  assert.deepEqual(selectCueForIntent({ type: 'RESOLVE_RENT', choice: 'pay' }), { sound: 'coin', haptic: 'medium' });
  assert.deepEqual(selectCueForIntent({ type: 'RESOLVE_RENT', choice: 'duel_rent' }), { sound: 'drum', haptic: 'duelClash' });
  assert.deepEqual(selectCueForIntent({ type: 'LEAVE_JAIL', method: 'pay' }), { sound: 'coin', haptic: 'light' });
  assert.deepEqual(selectCueForIntent({ type: 'LEAVE_JAIL', method: 'card' }), { sound: null, haptic: 'light' });

  assert.deepEqual(selectCueForIntent({ type: 'OFFER_DUEL_DECISION', accept: true, opponentId: 'p2' }), {
    sound: 'drum',
    haptic: 'duelClash'
  });
  assert.deepEqual(selectCueForIntent({ type: 'OFFER_DUEL_DECISION', accept: false }), {
    sound: null,
    haptic: 'light'
  });
  assert.deepEqual(selectCueForIntent({ type: 'DUEL_FARRAH_REROLL', playerId: 'p1' }), {
    sound: 'drum',
    haptic: 'duelClash'
  });
  assert.deepEqual(selectCueForIntent({ type: 'FINALIZE_DUEL' }), { sound: 'drum', haptic: 'duelClash' });

  assert.deepEqual(selectCueForIntent({ type: 'END_TURN' }), { sound: null, haptic: 'light' });
});

test('shouldPlaySound gates on mute state, non-null cue, and available audio source', () => {
  assert.equal(shouldPlaySound(true, 'dice', true), true);
  assert.equal(shouldPlaySound(false, 'dice', true), false);
  assert.equal(shouldPlaySound(true, null, true), false);
  assert.equal(shouldPlaySound(true, 'victory', false), false);
});

test('persisted sound preference round-trips safely and defaults to enabled', () => {
  assert.equal(parsePersistedSoundEnabled(null), true);
  assert.equal(parsePersistedSoundEnabled(''), true);
  assert.equal(parsePersistedSoundEnabled('corrupt'), true);
  assert.equal(parsePersistedSoundEnabled('true'), true);
  assert.equal(parsePersistedSoundEnabled('1'), true);
  assert.equal(parsePersistedSoundEnabled('false'), false);
  assert.equal(parsePersistedSoundEnabled('0'), false);

  assert.equal(serializeSoundEnabled(true), 'true');
  assert.equal(serializeSoundEnabled(false), 'false');
});

test('dispatchGameplayCue pairs haptics with sound when unmuted and suppresses audio when muted', () => {
  const played: string[] = [];
  const felt: string[] = [];

  dispatchGameplayCue(
    { sound: 'drum', haptic: 'duelClash' },
    {
      soundEnabled: true,
      hasSource: () => true,
      playSound: (key) => {
        played.push(key);
      },
      triggerHaptic: (haptic) => {
        felt.push(haptic);
      }
    }
  );
  assert.deepEqual(played, ['drum']);
  assert.deepEqual(felt, ['duelClash']);

  dispatchGameplayCue(
    { sound: 'coin', haptic: 'medium' },
    {
      soundEnabled: false,
      hasSource: () => true,
      playSound: (key) => {
        played.push(key);
      },
      triggerHaptic: (haptic) => {
        felt.push(haptic);
      }
    }
  );
  assert.deepEqual(played, ['drum']);
  assert.deepEqual(felt, ['duelClash', 'medium']);
});
