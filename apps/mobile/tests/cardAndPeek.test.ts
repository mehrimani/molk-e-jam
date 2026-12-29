import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, dispatchIntent } from '@molk/engine';
import { moveCardIndex } from '../src/features/board/lib/peekDeck.ts';

function createOfflineTestGame(humanToken: 'simurgh' | 'jam') {
  return createGame({
    mode: 'advanced',
    players: [
      { id: 'local-human', name: 'Hero', tokenId: humanToken, isAI: false },
      { id: 'ai-1', name: 'AI-1', tokenId: 'rakhsh', isAI: true, aiDifficulty: 'normal' }
    ]
  });
}

test('moveCardIndex reorders cards while preserving set integrity and immutability', () => {
  const original = ['c1', 'c2', 'c3'];

  assert.deepEqual(moveCardIndex(original, 1, 0), ['c2', 'c1', 'c3']);
  assert.deepEqual(moveCardIndex(original, 0, 2), ['c2', 'c3', 'c1']);
  assert.deepEqual(moveCardIndex(original, 2, 0), ['c3', 'c1', 'c2']);
  assert.deepEqual(original, ['c1', 'c2', 'c3']);

  const moved = moveCardIndex(original, 0, 1);
  assert.deepEqual([...moved].sort(), [...original].sort());
  assert.equal(moved.length, original.length);
});

test('moveCardIndex leaves card order unchanged for out-of-bounds, non-integer, or identical indices', () => {
  const original = ['c1', 'c2', 'c3'];

  assert.deepEqual(moveCardIndex(original, -1, 1), original);
  assert.deepEqual(moveCardIndex(original, 1, -1), original);
  assert.deepEqual(moveCardIndex(original, 0, 3), original);
  assert.deepEqual(moveCardIndex(original, 3, 0), original);
  assert.deepEqual(moveCardIndex(original, 1, 1), original);
  assert.deepEqual(moveCardIndex(original, Number.NaN, 1), original);
  assert.deepEqual(moveCardIndex(original, 0.5, 1), original);
  assert.deepEqual(moveCardIndex([], 0, 1), []);

  const copy = moveCardIndex(original, -1, 1);
  assert.notEqual(copy, original);
});

test('offline engine handles SIMURGH_SWAP_CARD once and RESOLVE_CARD applies gain effect', () => {
  const state = createOfflineTestGame('simurgh');
  const firstCard = {
    id: 'test_gain_1',
    title: 'Test Gain 1',
    text: 'Gain 40',
    action: 'gain',
    amount: 40,
    deckType: 'chance' as const
  };
  const replacementCard = {
    id: 'test_gain_2',
    title: 'Test Gain 2',
    text: 'Gain 90',
    action: 'gain',
    amount: 90,
    deckType: 'chance' as const
  };

  state.decks.chance.unshift(replacementCard);
  state.phase = 'card_drawn';
  state.pendingCard = { card: firstCard, deckType: 'chance', canSwap: true };

  const startMoney = state.players[0].money;

  assert.equal(dispatchIntent(state, { type: 'SIMURGH_SWAP_CARD' }), true);
  assert.equal(state.pendingCard?.card.id, 'test_gain_2');
  assert.equal(state.pendingCard?.canSwap, false);
  assert.equal(state.players[0].powerReady, false);
  assert.equal(state.decks.chance.at(-1)?.id, 'test_gain_1');
  assert.equal(dispatchIntent(state, { type: 'SIMURGH_SWAP_CARD' }), false);

  assert.equal(dispatchIntent(state, { type: 'RESOLVE_CARD' }), true);
  assert.equal(state.pendingCard, null);
  assert.equal(state.phase, 'post_action');
  assert.equal(state.players[0].money, startMoney + 90);
});

test('offline engine handles PEEK_CARDS and REORDER_PEEKED using moveCardIndex', () => {
  const state = createOfflineTestGame('jam');
  const initialTopThree = state.decks.chance.slice(0, 3).map((card) => card.id);

  assert.equal(dispatchIntent(state, { type: 'PEEK_CARDS', deckType: 'chance' }), true);
  assert.ok(state.peekModal);
  assert.equal(state.peekModal.deckType, 'chance');
  assert.deepEqual(
    state.peekModal.cards.map((card) => card.id),
    initialTopThree
  );
  assert.equal(state.players[0].powerReady, false);

  const invalidRejected = dispatchIntent(state, {
    type: 'REORDER_PEEKED',
    deckType: 'chance',
    orderedIds: [initialTopThree[0]]
  });
  assert.equal(invalidRejected, false);
  assert.ok(state.peekModal);

  const reorderedIds = moveCardIndex(initialTopThree, 2, 0);
  const reordered = dispatchIntent(state, {
    type: 'REORDER_PEEKED',
    deckType: 'chance',
    orderedIds: reorderedIds
  });
  assert.equal(reordered, true);
  assert.equal(state.peekModal, null);
  assert.deepEqual(
    state.decks.chance.slice(0, 3).map((card) => card.id),
    reorderedIds
  );
});
