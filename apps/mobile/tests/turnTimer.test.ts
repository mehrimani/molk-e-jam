import test from 'node:test';
import assert from 'node:assert/strict';
import { computeRemainingSeconds } from '../src/features/board/lib/turnTimer.ts';

test('computeRemainingSeconds returns remaining whole seconds rounded up for future timestamps', () => {
  const now = Date.parse('2026-06-01T12:00:00.000Z');
  assert.equal(computeRemainingSeconds('2026-06-01T12:00:35.000Z', now), 35);
  assert.equal(computeRemainingSeconds('2026-06-01T12:00:15.000Z', now), 15);
  assert.equal(computeRemainingSeconds('2026-06-01T12:00:10.100Z', now), 11);
  assert.equal(computeRemainingSeconds('2026-06-01T12:00:00.001Z', now), 1);
});

test('computeRemainingSeconds clamps exact expiry and past timestamps to zero', () => {
  const now = Date.parse('2026-06-01T12:00:15.000Z');
  assert.equal(computeRemainingSeconds('2026-06-01T12:00:15.000Z', now), 0);
  assert.equal(computeRemainingSeconds('2026-06-01T12:00:14.999Z', now), 0);
  assert.equal(computeRemainingSeconds('2026-06-01T11:55:00.000Z', now), 0);
});

test('computeRemainingSeconds returns zero for missing or invalid timestamps', () => {
  const now = Date.parse('2026-06-01T12:00:00.000Z');
  assert.equal(computeRemainingSeconds(null, now), 0);
  assert.equal(computeRemainingSeconds(undefined, now), 0);
  assert.equal(computeRemainingSeconds('', now), 0);
  assert.equal(computeRemainingSeconds('invalid-timestamp', now), 0);
  assert.equal(computeRemainingSeconds('2026-06-01T12:00:15.000Z', Number.NaN), 0);
  assert.equal(computeRemainingSeconds('2026-06-01T12:00:15.000Z', Number.POSITIVE_INFINITY), 0);
});
