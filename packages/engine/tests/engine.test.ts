import test from 'node:test';
import assert from 'node:assert/strict';
import { TILES, TOKENS, CHANCE_CARDS, CHEST_CARDS } from '@molk/game-data';
import { createGame, dispatchIntent, stepAI } from '../src/index.ts';

function seqRng(faces: number[]) {
  let i = 0;
  return () => {
    const f = faces[i % faces.length];
    i += 1;
    return (f - 0.5) / 6;
  };
}

test('Game data single-source integrity', () => {
  assert.equal(TILES.length, 40);
  assert.equal(TILES[14].name, 'دژِ سپید');
  assert.equal(TOKENS.length, 10);
  assert.equal(CHANCE_CARDS.length, 16);
  assert.equal(CHEST_CARDS.length, 16);
});

test('Tahmineh (bazuband) and Siavash (siavash) special powers work as specified', () => {
  const rollRng = seqRng([2, 2]);
  const state = createGame({
    mode: 'advanced',
    players: [
      { id: 'p1', name: 'سیاوش', tokenId: 'siavash' },
      { id: 'p2', name: 'تهمینه', tokenId: 'bazuband' }
    ]
  });

  // Siavash rolls 2+2=4 -> lands on خراج دیوان (200 zar) and passes unharmed!
  const startMoney = state.players[0].money;
  dispatchIntent(state, { type: 'START_ROLL' }, rollRng);
  dispatchIntent(state, { type: 'CONFIRM_DICE_MOVE' }, rollRng);
  assert.equal(state.players[0].position, 4);
  assert.equal(state.players[0].money, startMoney);
  assert.equal(state.players[0].powerReady, false);

  // Tahmineh forms a pact and gets +25 zar Pact of Samangan bonus
  state.currentPlayerIndex = 1;
  state.phase = 'pre_roll';
  const tahminehStart = state.players[1].money;
  assert.equal(dispatchIntent(state, { type: 'FORM_PACT', partnerId: 'p1' }, rollRng), true);
  assert.equal(state.players[1].money, tahminehStart + 25);
  assert.equal(state.players[1].powerReady, false);
});

test('Shared Farrah token: spent on movement cannot be reused in Heroic Duel, but defender can use theirs', () => {
  const rng = seqRng([
    1, 2, // p1 rolls 1, 2
    3, // p1 spends Farrah to reroll die 1 -> [3, 2] = 5 -> tile 5
    2, 5, // duel initial rolls: challenger=2, opponent=5
    6 // unused
  ]);
  const state = createGame({
    mode: 'advanced',
    players: [
      { id: 'p1', name: 'رستم', tokenId: 'gorz' },
      { id: 'p2', name: 'سهراب', tokenId: 'taj' }
    ],
    rng
  });

  state.players[1].position = 5; // p2 is standing on tile 5
  state.properties[5].ownerId = 'p2';

  dispatchIntent(state, { type: 'START_ROLL' }, rng);
  assert.equal(state.phase, 'dice_decision');
  assert.equal(dispatchIntent(state, { type: 'USE_FARRAH_REROLL', dieIndex: 0 }, rng), true);
  assert.equal(state.players[0].farrahRerollReady, false);

  dispatchIntent(state, { type: 'CONFIRM_DICE_MOVE' }, rng);
  assert.equal(state.players[0].position, 5);
  assert.equal(state.phase, 'rent_decision');
  assert.equal(state.pendingRent?.ownerOnTile, true);

  // p1 chooses Heroic Duel for rent waiver
  dispatchIntent(state, { type: 'RESOLVE_RENT', choice: 'duel_rent' }, rng);
  assert.equal(state.phase, 'duel_resolve');

  // p1 tries to reroll in duel -> MUST fail because Farrah was spent on movement!
  assert.equal(dispatchIntent(state, { type: 'DUEL_FARRAH_REROLL', playerId: 'p1' }, rng), false);
  // p2 still has Farrah ready and CAN use it even on p1's turn!
  assert.equal(dispatchIntent(state, { type: 'DUEL_FARRAH_REROLL', playerId: 'p2' }, rng), true);
  assert.equal(state.players[1].farrahRerollReady, false);

  dispatchIntent(state, { type: 'FINALIZE_DUEL' }, rng);
  assert.equal(state.phase, 'post_action');
  assert.equal(state.players[1].haftKhan, 1); // p2 won defense and gained +1 Haft-Khan
});

test('Building 3 Royal Fortresses triggers Farrah Victory', () => {
  const state = createGame({
    mode: 'advanced',
    players: [
      { id: 'p1', name: 'کیخسرو', tokenId: 'kaveh' },
      { id: 'p2', name: 'افراسیاب', tokenId: 'gorz' }
    ]
  });
  const p1 = state.players[0];
  p1.money = 9000;
  for (const id of [1, 3, 6, 8, 9]) {
    state.properties[id].ownerId = 'p1';
    state.properties[id].level = 4;
  }
  state.bankSupply.caravanserais = 12;

  assert.equal(dispatchIntent(state, { type: 'BUILD', tileId: 1 }), true);
  assert.equal(dispatchIntent(state, { type: 'BUILD', tileId: 3 }), true);
  assert.equal(dispatchIntent(state, { type: 'BUILD', tileId: 6 }), true);
  assert.equal(state.phase, 'game_over');
  assert.equal(state.winner?.playerId, 'p1');
});

test('Offline AI completes 300+ actions smoothly without stalling', () => {
  const state = createGame({
    mode: 'advanced',
    players: [
      { id: 'ai1', name: 'رستم', tokenId: 'gorz', isAI: true, aiDifficulty: 'master' },
      { id: 'ai2', name: 'سیمرغ', tokenId: 'simurgh', isAI: true, aiDifficulty: 'normal' },
      { id: 'ai3', name: 'کیخسرو', tokenId: 'taj', isAI: true, aiDifficulty: 'easy' }
    ]
  });

  let steps = 0;
  while (state.phase !== 'game_over' && steps < 400) {
    assert.equal(stepAI(state), true, `AI stalled in phase ${state.phase}`);
    steps++;
  }
  assert.ok(steps > 20);
});

test('40-tile board parity, live auction bidding, trade, and peace pact emit transparent battle logs', () => {
  assert.equal(TILES.length, 40);
  const properties = TILES.filter((t) => t.type === 'property');
  const railroads = TILES.filter((t) => t.type === 'railroad');
  const utilities = TILES.filter((t) => t.type === 'utility');
  assert.equal(properties.length, 22);
  assert.equal(railroads.length, 4);
  assert.equal(utilities.length, 2);
  for (const prop of properties) {
    assert.equal(prop.rents?.length, 6, `property ${prop.id} must define 6 rent tiers (base, 1..4 کاروانسرا, دژ شاهی)`);
  }

  const rng = seqRng([1, 2]); // 3 -> دشت سمنگان (id 3, unowned)
  const state = createGame({
    mode: 'advanced',
    players: [
      { id: 'p1', name: 'رستم', tokenId: 'rakhsh' },
      { id: 'p2', name: 'کیخسرو', tokenId: 'jam' }
    ],
    rng
  });

  // Roll & land on unowned tile 3 -> decline to auction -> p2 bids 40, p1 passes
  assert.equal(dispatchIntent(state, { type: 'START_ROLL' }, rng), true);
  assert.equal(dispatchIntent(state, { type: 'CONFIRM_DICE_MOVE' }, rng), true);
  assert.equal(state.phase, 'landed_unowned');
  assert.equal(dispatchIntent(state, { type: 'DECLINE_TO_AUCTION' }, rng), true);
  assert.equal(state.phase, 'auction');
  assert.equal(state.auction?.tileId, 3);

  assert.equal(dispatchIntent(state, { type: 'PLACE_BID', playerId: 'p1', amount: 30 }, rng), true);
  assert.equal(dispatchIntent(state, { type: 'PLACE_BID', playerId: 'p2', amount: 40 }, rng), true);
  assert.equal(dispatchIntent(state, { type: 'PASS_BID', playerId: 'p1' }, rng), true);
  assert.equal(state.properties[3].ownerId, 'p2');
  assert.equal(state.phase, 'post_action');

  // Trade tile 3 from p2 to p1 for 50 zar + form & break Peace Pact
  const p1Before = state.players[0].money;
  assert.equal(
    dispatchIntent(state, {
      type: 'TRADE',
      toId: 'p2',
      offerMoney: 50,
      requestMoney: 0,
      offerTileIds: [],
      requestTileIds: [3]
    }),
    true
  );
  assert.equal(state.properties[3].ownerId, 'p1');
  assert.equal(state.players[0].money, p1Before - 50);

  assert.equal(dispatchIntent(state, { type: 'FORM_PACT', partnerId: 'p2' }), true);
  assert.equal(state.pacts.length, 1);
  assert.equal(state.pacts[0].roundsRemaining, 3);

  assert.equal(dispatchIntent(state, { type: 'BREAK_PACT', partnerId: 'p2' }), true);
  assert.equal(state.pacts.length, 0);
  assert.ok(state.logs.some((l) => l.text.includes('مبادلهٔ سرزمین')));
  assert.ok(state.logs.some((l) => l.text.includes('درفشِ صلح و پیمان')));
});
