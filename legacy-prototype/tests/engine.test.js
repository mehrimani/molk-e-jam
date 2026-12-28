'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Data = require('../web/data.js');
const Engine = require('../web/engine.js');

function seqRng(values) {
  let i = 0;
  return () => {
    const v = values[i % values.length];
    i += 1;
    return v;
  };
}

// Convert die face 1..6 to rng float in [0, 1)
function dieVal(face) {
  return (face - 0.5) / 6;
}

test('Board data integrity: 40 tiles, 8 tokens, 16+16 cards', () => {
  assert.equal(Data.TILES.length, 40);
  assert.equal(Data.TOKENS.length, 8);
  assert.equal(Data.CHANCE_CARDS.length, 16);
  assert.equal(Data.CHEST_CARDS.length, 16);
  Data.TILES.forEach((tile, idx) => {
    assert.equal(tile.id, idx);
  });
});

test('Taj-e Kiani receives 240 zar on passing GO while standard token receives 200', () => {
  const state = Engine.createGame({
    mode: 'advanced',
    players: [
      { id: 'p1', name: 'تاج‌دار', tokenId: 'taj' },
      { id: 'p2', name: 'درفش‌دار', tokenId: 'derafsh' }
    ],
    rng: seqRng([dieVal(5), dieVal(6)]) // always rolls 11
  });

  state.players[0].position = 35; // 35 + 11 -> 6 (passes GO)
  Engine.startRoll(state);
  assert.equal(state.phase, 'dice_decision');
  Engine.confirmDiceMove(state);
  // Landed on tile 6 (Zabulistan, unowned, price 100)
  assert.equal(state.players[0].position, 6);
  assert.equal(state.players[0].money, 1500 + 240);
});

test('Derafsh-e Kaviani grants 20 zar discount on property purchase once per lap', () => {
  const state = Engine.createGame({
    mode: 'advanced',
    players: [
      { id: 'p1', name: 'کاوه', tokenId: 'derafsh' },
      { id: 'p2', name: 'زال', tokenId: 'simurgh' }
    ],
    rng: seqRng([dieVal(1), dieVal(2)]) // rolls 3 -> tile 3 (Samanagan, price 60)
  });

  Engine.startRoll(state);
  Engine.confirmDiceMove(state);
  assert.equal(state.phase, 'landed_unowned');
  assert.equal(Engine.buyCurrentProperty(state), true);
  assert.equal(state.players[0].money, 1500 - 40); // 60 - 20 discount
  assert.equal(state.players[0].powerReady, false);
  assert.equal(state.properties[3].ownerId, 'p1');
});

test('Building 3 Fortresses (دژ شاهی) triggers Farrah Victory in advanced mode', () => {
  const state = Engine.createGame({
    mode: 'advanced',
    players: [
      { id: 'p1', name: 'کیخسرو', tokenId: 'kaveh' },
      { id: 'p2', name: 'رستم', tokenId: 'gorz' }
    ]
  });

  const p1 = state.players[0];
  p1.money = 10000;
  // Give brown monopoly (1, 3) and lightblue monopoly (6, 8, 9)
  for (const id of [1, 3, 6, 8, 9]) {
    state.properties[id].ownerId = 'p1';
  }
  // Pre-set level 4 on brown and tile 6, 8, 9 to test building 3 fortresses cleanly
  for (const id of [1, 3, 6, 8, 9]) {
    state.properties[id].level = 4;
  }
  state.bankSupply.caravanserais = 12;

  assert.equal(Engine.buildOnTile(state, 1), true);
  assert.equal(p1.farrahBadges, 1);
  assert.equal(p1.haftKhan, 1); // first fortress bonus

  assert.equal(Engine.buildOnTile(state, 3), true);
  assert.equal(p1.farrahBadges, 2);

  assert.equal(Engine.buildOnTile(state, 6), true);
  assert.equal(p1.farrahBadges, 3);
  assert.equal(state.phase, 'game_over');
  assert.equal(state.winner.playerId, 'p1');
});

test('Gorz-e Gavsar halves rent on un-fortressed opponent property', () => {
  const state = Engine.createGame({
    mode: 'advanced',
    players: [
      { id: 'p1', name: 'فریدون', tokenId: 'gorz' },
      { id: 'p2', name: 'تور', tokenId: 'taj' }
    ],
    rng: seqRng([dieVal(1), dieVal(2)]) // rolls 3 -> tile 3
  });

  state.properties[3].ownerId = 'p2';
  state.properties[3].level = 2; // rent = 60

  Engine.startRoll(state);
  Engine.confirmDiceMove(state);
  assert.equal(state.phase, 'rent_decision');
  assert.equal(state.pendingRent.amount, 60);
  assert.equal(state.pendingRent.canUseGorz, true);

  Engine.resolveRentDecision(state, 'gorz');
  assert.equal(state.players[0].money, 1500 - 30);
  assert.equal(state.players[1].money, 1500 + 30);
  assert.equal(state.players[0].powerReady, false);
});

test('Peace Pact blocks rent until broken or expired, and breaking incurs 100 zar fine', () => {
  const state = Engine.createGame({
    mode: 'advanced',
    players: [
      { id: 'p1', name: 'سیاوش', tokenId: 'jam' },
      { id: 'p2', name: 'پیران', tokenId: 'rakhsh' }
    ],
    rng: seqRng([dieVal(1), dieVal(2)]) // rolls 3 -> tile 3
  });

  state.properties[3].ownerId = 'p2';
  state.properties[3].level = 1; // rent 20

  assert.equal(Engine.formPact(state, 'p1', 'p2'), true);
  Engine.startRoll(state);
  Engine.confirmDiceMove(state);
  // Rent should be waived due to active pact
  assert.equal(state.players[0].money, 1500);
  assert.equal(state.phase, 'post_action');

  // Breaking pact costs 100 zar
  assert.equal(Engine.breakPact(state, 'p1', 'p2'), true);
  assert.equal(state.players[0].money, 1400);
});

test('Auction awards property to highest bidder when declined', () => {
  const state = Engine.createGame({
    mode: 'advanced',
    players: [
      { id: 'p1', name: 'آرش', tokenId: 'arash' },
      { id: 'p2', name: 'زال', tokenId: 'simurgh' }
    ],
    rng: seqRng([dieVal(1), dieVal(2)]) // tile 3
  });

  Engine.startRoll(state);
  Engine.confirmDiceMove(state);
  assert.equal(state.phase, 'landed_unowned');
  assert.equal(Engine.declineAndStartAuction(state), true);
  assert.equal(state.phase, 'auction');

  assert.equal(Engine.placeAuctionBid(state, 'p1', 20), true);
  assert.equal(Engine.placeAuctionBid(state, 'p2', 30), true);
  assert.equal(Engine.passAuctionBid(state, 'p1'), true);

  assert.equal(state.phase, 'post_action');
  assert.equal(state.properties[3].ownerId, 'p2');
  assert.equal(state.players[1].money, 1500 - 30);
});

test('AI players can play turns without getting stuck', () => {
  const state = Engine.createGame({
    mode: 'advanced',
    players: [
      { id: 'p1', name: 'هوش مصنوعی ۱', tokenId: 'gorz', isAI: true },
      { id: 'p2', name: 'هوش مصنوعی ۲', tokenId: 'taj', isAI: true }
    ]
  });

  let steps = 0;
  while (state.phase !== 'game_over' && steps < 600) {
    const moved = Engine.stepAI(state);
    assert.equal(moved, true, `AI got stuck in phase ${state.phase}`);
    steps++;
  }
  assert.ok(steps > 10);
});
