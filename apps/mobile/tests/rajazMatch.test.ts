import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { RajazBroadcastEvent } from '@molk/contracts';
import type { RajazVerseDef } from '@molk/game-data';
import {
  RAJAZ_COOLDOWN_MS,
  canSendRajaz,
  filterMutedRajazBroadcasts,
  getRajazCooldownRemainingSeconds,
  isRajazSenderMuted,
  resolvePinnedRajazVerses
} from '../src/features/rajaz/lib/rajazCooldown.ts';

function makeVerse(id: string, heroFa: string): RajazVerseDef {
  return {
    id,
    firstHemistich: `hemistich-1-${id}`,
    secondHemistich: `hemistich-2-${id}`,
    fullText: `verse-${id}`,
    heroFa,
    situation: 'duel',
    situationFa: 'duel',
    tags: []
  };
}

function makeBroadcast(senderPlayerId: string, itemId: string): RajazBroadcastEvent {
  return {
    roomCode: 'ROOM1',
    senderPlayerId,
    senderUserId: `user-${senderPlayerId}`,
    senderName: senderPlayerId,
    senderTokenId: 'rakhsh',
    kind: 'verse',
    itemId,
    displayText: `text-${itemId}`,
    symbol: null,
    heroFa: null,
    situation: 'duel',
    sentAtUtc: '2026-01-01T00:00:00.000Z'
  };
}

test('rajaz cooldown returns ceiling seconds remaining and disables sending until expired', () => {
  const now = 10_000;
  assert.equal(RAJAZ_COOLDOWN_MS, 2000);

  assert.equal(getRajazCooldownRemainingSeconds(0, now), 0);
  assert.equal(getRajazCooldownRemainingSeconds(-500, now), 0);
  assert.equal(getRajazCooldownRemainingSeconds(Number.NaN, now), 0);
  assert.equal(getRajazCooldownRemainingSeconds(Number.POSITIVE_INFINITY, now), 0);
  assert.equal(getRajazCooldownRemainingSeconds(now - 1, now), 0);
  assert.equal(getRajazCooldownRemainingSeconds(now, now), 0);

  assert.equal(getRajazCooldownRemainingSeconds(now + 1, now), 1);
  assert.equal(getRajazCooldownRemainingSeconds(now + 999, now), 1);
  assert.equal(getRajazCooldownRemainingSeconds(now + 1001, now), 2);
  assert.equal(getRajazCooldownRemainingSeconds(now + RAJAZ_COOLDOWN_MS, now), 2);

  assert.equal(canSendRajaz(0, now), true);
  assert.equal(canSendRajaz(now, now), true);
  assert.equal(canSendRajaz(now + 1, now), false);
  assert.equal(canSendRajaz(now + RAJAZ_COOLDOWN_MS, now), false);
});

test('rajaz mute helpers hide broadcasts from muted opponents while preserving order', () => {
  const events = [
    makeBroadcast('p1', 'v1'),
    makeBroadcast('p2', 'v2'),
    makeBroadcast('p3', 'v3'),
    makeBroadcast('p2', 'v4')
  ];

  assert.equal(isRajazSenderMuted('p2', ['p2', 'p4']), true);
  assert.equal(isRajazSenderMuted('p1', ['p2', 'p4']), false);

  assert.deepEqual(
    filterMutedRajazBroadcasts(events, []).map((e) => e.itemId),
    ['v1', 'v2', 'v3', 'v4']
  );

  assert.deepEqual(
    filterMutedRajazBroadcasts(events, ['p2']).map((e) => e.itemId),
    ['v1', 'v3']
  );

  assert.deepEqual(filterMutedRajazBroadcasts(events, ['p1', 'p2', 'p3']), []);
});

test('resolvePinnedRajazVerses preserves pin order, deduplicates, caps at 3, and falls back', () => {
  const catalog = [
    makeVerse('v1', 'Rostam'),
    makeVerse('v2', 'Tahmineh'),
    makeVerse('v3', 'Siavash'),
    makeVerse('v4', 'Arash')
  ];

  assert.deepEqual(
    resolvePinnedRajazVerses(catalog, ['v4', 'missing', 'v1', 'v4', 'v3', 'v2']).map((v) => v.id),
    ['v4', 'v1', 'v3']
  );

  assert.deepEqual(
    resolvePinnedRajazVerses(catalog, []).map((v) => v.id),
    ['v1', 'v2', 'v3']
  );

  assert.deepEqual(
    resolvePinnedRajazVerses(catalog, ['unknown-a', 'unknown-b']).map((v) => v.id),
    ['v1', 'v2', 'v3']
  );

  assert.deepEqual(
    resolvePinnedRajazVerses(catalog, ['v2']).map((v) => v.id),
    ['v2']
  );

  assert.deepEqual(resolvePinnedRajazVerses([], ['v1']), []);
});

test('match UI contains no free-text chat input (TextInput)', () => {
  const mobileSrc = path.resolve(import.meta.dirname, '../src');
  const matchUiFiles = [
    'app/match/[roomCode].tsx',
    'features/board/ui/BoardBottomSheet.tsx',
    'features/board/ui/RajazMatchTab.tsx',
    'features/board/ui/TurnActionBar.tsx',
    'features/board/ui/LiveMatchModals.tsx'
  ];

  for (const rel of matchUiFiles) {
    const full = path.join(mobileSrc, rel);
    assert.ok(fs.existsSync(full), `Expected match UI file to exist: ${rel}`);
    const content = fs.readFileSync(full, 'utf8');
    assert.ok(!/\bTextInput\b/.test(content), `Free-text TextInput forbidden in match UI: ${rel}`);
  }
});
