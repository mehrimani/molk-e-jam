import test from 'node:test';
import assert from 'node:assert/strict';
import { RAJAZ_EMOJIS, RAJAZ_VERSES } from '@molk/game-data';
import { filterRajazVerses, normalizePersianSearchText } from '../src/features/rajaz/lib/rajazSearch.ts';

test('Rajaz shared dataset exposes authentic Iranian mythological emojis and Shahnameh verses', () => {
  assert.ok(RAJAZ_EMOJIS.length >= 16, `Expected >= 16 mythological emojis, got ${RAJAZ_EMOJIS.length}`);
  assert.ok(RAJAZ_VERSES.length >= 30, `Expected >= 30 Shahnameh verses, got ${RAJAZ_VERSES.length}`);

  const emojiIds = new Set(RAJAZ_EMOJIS.map((e) => e.id));
  const verseIds = new Set(RAJAZ_VERSES.map((v) => v.id));
  assert.equal(emojiIds.size, RAJAZ_EMOJIS.length, 'Emoji IDs must be unique');
  assert.equal(verseIds.size, RAJAZ_VERSES.length, 'Verse IDs must be unique');

  const situations = new Set(RAJAZ_VERSES.map((v) => v.situation));
  for (const required of ['duel', 'victory', 'fortress', 'escape', 'greeting', 'taunt']) {
    assert.ok(situations.has(required as never), `Missing situation tag: ${required}`);
  }
});

test('Persian search normalizes Arabic kaf/yeh and harakat diacritics across verses and situations', () => {
  assert.equal(normalizePersianSearchText('رُستَمِ دَستان'), 'رستم دستان');
  assert.equal(normalizePersianSearchText('كمانِ آرش يكي'), 'کمان آرش یکی');

  const rostamVerses = filterRajazVerses(RAJAZ_VERSES, 'رستم', 'all');
  assert.ok(rostamVerses.length >= 5, 'Should find multiple Rostam verses without diacritics');

  const escapeVerses = filterRajazVerses(RAJAZ_VERSES, 'چاه', 'escape');
  assert.ok(escapeVerses.length >= 3, 'Should filter escape verses mentioning چاه');
  assert.ok(escapeVerses.every((v) => v.situation === 'escape'));
});
