import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, dispatchIntent } from '@molk/engine';
import type { GameState } from '@molk/contracts';
import {
  PACT_EARLY_BREAK_PENALTY,
  canFormPact,
  evaluateBreakPact,
  findActivePact,
  getActivePactsForPlayer,
  getTradeablePartners,
  getTradeableTiles,
  parseGoldAmount,
  validateTradeDraft
} from '../src/features/board/lib/tradePact.ts';
import { getAssetControls } from '../src/features/board/lib/assetEligibility.ts';

function makeAdvancedMatch(): GameState {
  return createGame({
    mode: 'advanced',
    players: [
      { id: 'p1', name: 'Rostam', tokenId: 'rakhsh', isAI: false },
      { id: 'p2', name: 'Sohrab', tokenId: 'bazuband', isAI: false },
      { id: 'p3', name: 'Arash', tokenId: 'arash', isAI: false }
    ]
  });
}

test('parseGoldAmount handles ASCII, Persian, and Arabic digits and rejects negative or invalid values', () => {
  assert.equal(parseGoldAmount(''), 0);
  assert.equal(parseGoldAmount('   '), 0);
  assert.equal(parseGoldAmount('150'), 150);
  assert.equal(parseGoldAmount('1,250'), 1250);
  assert.equal(parseGoldAmount('\u06F2\u06F5\u06F0'), 250);
  assert.equal(parseGoldAmount('\u0661\u0660\u0660'), 100);
  assert.equal(parseGoldAmount('-50'), null);
  assert.equal(parseGoldAmount('12.5'), null);
  assert.equal(parseGoldAmount('abc'), null);
});

test('validateTradeDraft validates funds, non-negative amounts, owned level-0 deeds (including mortgaged), and rejects empty or invalid trades', () => {
  const state = makeAdvancedMatch();
  state.players[0].money = 300;
  state.players[1].money = 200;
  state.properties[1].ownerId = 'p1';
  state.properties[3].ownerId = 'p1';
  state.properties[3].mortgaged = true;
  state.properties[6].ownerId = 'p2';
  state.properties[8].ownerId = 'p2';
  state.properties[8].level = 1;

  assert.equal(getTradeablePartners(state, 'p1').length, 2);
  assert.deepEqual(
    getTradeableTiles(state, 'p1').map((t) => t.id),
    [1, 3]
  );
  assert.deepEqual(
    getTradeableTiles(state, 'p2').map((t) => t.id),
    [6]
  );

  // Valid trade
  const ok = validateTradeDraft(state, 'p1', {
    toId: 'p2',
    offerMoney: 100,
    requestMoney: 50,
    offerTileIds: [1],
    requestTileIds: [6]
  });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.errors, []);

  // Empty trade rejected
  const empty = validateTradeDraft(state, 'p1', {
    toId: 'p2',
    offerMoney: 0,
    requestMoney: 0,
    offerTileIds: [],
    requestTileIds: []
  });
  assert.equal(empty.ok, false);
  assert.ok(empty.errors.includes('empty_trade'));

  // Null, negative and NaN amounts rejected
  const nullAmt = validateTradeDraft(state, 'p1', {
    toId: 'p2',
    offerMoney: null,
    requestMoney: null,
    offerTileIds: [],
    requestTileIds: []
  });
  assert.equal(nullAmt.ok, false);
  assert.ok(nullAmt.errors.includes('invalid_offer_money'));
  assert.ok(nullAmt.errors.includes('invalid_request_money'));

  const neg = validateTradeDraft(state, 'p1', {
    toId: 'p2',
    offerMoney: -10,
    requestMoney: Number.NaN,
    offerTileIds: [],
    requestTileIds: []
  });
  assert.equal(neg.ok, false);
  assert.ok(neg.errors.includes('invalid_offer_money'));
  assert.ok(neg.errors.includes('invalid_request_money'));

  // Exceeding funds rejected
  const over = validateTradeDraft(state, 'p1', {
    toId: 'p2',
    offerMoney: 301,
    requestMoney: 201,
    offerTileIds: [],
    requestTileIds: []
  });
  assert.equal(over.ok, false);
  assert.ok(over.errors.includes('insufficient_offer_funds'));
  assert.ok(over.errors.includes('insufficient_request_funds'));

  // Mortgaged level-0 owned deed is allowed (matching @molk/engine)
  const mortgagedOk = validateTradeDraft(state, 'p1', {
    toId: 'p2',
    offerMoney: 0,
    requestMoney: 0,
    offerTileIds: [3],
    requestTileIds: []
  });
  assert.equal(mortgagedOk.ok, true);
  assert.deepEqual(mortgagedOk.errors, []);

  // Built and unowned tiles rejected
  const badTiles = validateTradeDraft(state, 'p1', {
    toId: 'p2',
    offerMoney: 0,
    requestMoney: 0,
    offerTileIds: [6],
    requestTileIds: [8, 1]
  });
  assert.equal(badTiles.ok, false);
  assert.ok(badTiles.errors.includes('offer_tile_not_owned'));
  assert.ok(badTiles.errors.includes('request_tile_has_buildings'));
  assert.ok(badTiles.errors.includes('request_tile_not_owned'));

  // Self and duplicate tile rejected
  const selfDup = validateTradeDraft(state, 'p1', {
    toId: 'p1',
    offerMoney: 10,
    requestMoney: 0,
    offerTileIds: [1, 1],
    requestTileIds: []
  });
  assert.equal(selfDup.ok, false);
  assert.ok(selfDup.errors.includes('same_player'));
  assert.ok(selfDup.errors.includes('duplicate_tile'));

  // Real engine accepts the valid trade
  const applied = dispatchIntent(state, {
    type: 'TRADE',
    toId: 'p2',
    offerMoney: 100,
    requestMoney: 50,
    offerTileIds: [1],
    requestTileIds: [6]
  });
  assert.equal(applied, true);
  assert.equal(state.players[0].money, 250);
  assert.equal(state.players[1].money, 250);
  assert.equal(state.properties[1].ownerId, 'p2');
  assert.equal(state.properties[6].ownerId, 'p1');
});

test('pact lookup, form eligibility, and early-break 100 gold penalty rules match engine', () => {
  assert.equal(PACT_EARLY_BREAK_PENALTY, 100);

  const classic = createGame({
    mode: 'classic',
    players: [
      { id: 'p1', name: 'Rostam', tokenId: 'rakhsh', isAI: false },
      { id: 'p2', name: 'Sohrab', tokenId: 'bazuband', isAI: false }
    ]
  });
  assert.deepEqual(canFormPact(classic, 'p1', 'p2'), { ok: false, reason: 'classic_mode' });

  const state = makeAdvancedMatch();
  assert.equal(findActivePact(state, 'p1', 'p2'), null);
  assert.deepEqual(canFormPact(state, 'p1', 'p2'), { ok: true });
  assert.equal(evaluateBreakPact(state, 'p1', 'p2').ok, false);

  // Expired pact ignored
  state.pacts.push({ p1: 'p1', p2: 'p3', roundsRemaining: 0 });
  assert.equal(findActivePact(state, 'p1', 'p3'), null);
  assert.equal(getActivePactsForPlayer(state, 'p1').length, 0);

  // Form real pact via engine
  assert.equal(dispatchIntent(state, { type: 'FORM_PACT', partnerId: 'p2' }), true);
  assert.equal(findActivePact(state, 'p2', 'p1')?.roundsRemaining, 3);
  assert.deepEqual(getActivePactsForPlayer(state, 'p1'), [
    { partnerId: 'p2', partnerName: 'Sohrab', roundsRemaining: 3 }
  ]);
  assert.deepEqual(canFormPact(state, 'p1', 'p2'), { ok: false, reason: 'already_active' });

  // Break check with enough funds
  const canBreakRich = evaluateBreakPact(state, 'p1', 'p2');
  assert.deepEqual(canBreakRich, {
    ok: true,
    penalty: 100,
    canAffordPenalty: true,
    willTriggerDebt: false,
    roundsRemaining: 3
  });

  // Break check when penalty triggers debt
  state.players[0].money = 40;
  const canBreakPoor = evaluateBreakPact(state, 'p1', 'p2');
  assert.deepEqual(canBreakPoor, {
    ok: true,
    penalty: 100,
    canAffordPenalty: false,
    willTriggerDebt: true,
    roundsRemaining: 3
  });

  // Break via engine applies 100 penalty and puts player in debt
  assert.equal(dispatchIntent(state, { type: 'BREAK_PACT', partnerId: 'p2' }), true);
  assert.equal(findActivePact(state, 'p1', 'p2'), null);
  assert.equal(state.phase, 'debt');
  assert.equal(state.pendingDebt?.amount, 100);
});

test('getAssetControls computes build, sell building, mortgage, and unmortgage costs and eligibility', () => {
  const state = makeAdvancedMatch();
  // Group brown: tiles 1 and 3
  state.properties[1].ownerId = 'p1';
  const noMono = getAssetControls(state, 'p1', 1);
  assert.equal(noMono.build.visible, true);
  assert.equal(noMono.build.enabled, false);
  assert.equal(noMono.build.reasonKey, 'mobile.board.assetReasonNoMonopoly');
  assert.equal(noMono.sell.visible, false);
  assert.equal(noMono.mortgage.enabled, true);

  // Give monopoly -> build enabled
  state.properties[3].ownerId = 'p1';
  const withMono = getAssetControls(state, 'p1', 1);
  assert.equal(withMono.build.enabled, true);
  assert.ok(withMono.build.cost > 0);
  assert.equal(withMono.build.isFortressUpgrade, false);

  // Build via engine on tile 1
  assert.equal(dispatchIntent(state, { type: 'BUILD', tileId: 1 }), true);
  const builtOne = getAssetControls(state, 'p1', 1);
  assert.equal(builtOne.sell.visible, true);
  assert.equal(builtOne.sell.enabled, true);
  assert.equal(builtOne.sell.refund, Math.floor(builtOne.build.cost / 2));
  assert.equal(builtOne.build.enabled, false);
  assert.equal(builtOne.build.reasonKey, 'mobile.board.assetReasonUnevenBuild');
  // Cannot mortgage either tile in group while building exists
  assert.equal(builtOne.mortgage.enabled, false);
  assert.equal(builtOne.mortgage.reasonKey, 'mobile.board.assetReasonHasBuildings');

  // Fortress upgrade check (level 4 across group)
  state.properties[1].level = 4;
  state.properties[3].level = 4;
  const fortReady = getAssetControls(state, 'p1', 1);
  assert.equal(fortReady.build.enabled, true);
  assert.equal(fortReady.build.isFortressUpgrade, true);

  // Level 5 selling blocked when bank caravanserais < 4
  state.properties[1].level = 5;
  state.bankSupply.caravanserais = 3;
  const sellBlocked = getAssetControls(state, 'p1', 1);
  assert.equal(sellBlocked.sell.enabled, false);
  assert.equal(sellBlocked.sell.reasonKey, 'mobile.board.assetReasonBankSupply');

  // Balanced sell guard on tile 3
  const unevenSell = getAssetControls(state, 'p1', 3);
  assert.equal(unevenSell.sell.enabled, false);
  assert.equal(unevenSell.sell.reasonKey, 'mobile.board.assetReasonUnevenSell');

  // Unmortgage payoff: standard 10% vs Bazuband waiver
  state.properties[1].level = 0;
  state.properties[3].level = 0;
  state.properties[1].mortgaged = true;
  const standardUnmort = getAssetControls(state, 'p1', 1);
  assert.equal(standardUnmort.mortgage.isMortgaged, true);
  assert.equal(standardUnmort.mortgage.amount, Math.ceil(standardUnmort.mortgageValue * 1.1));
  assert.equal(standardUnmort.mortgage.enabled, true);

  state.players[0].money = 1;
  assert.equal(getAssetControls(state, 'p1', 1).mortgage.enabled, false);
  assert.equal(
    getAssetControls(state, 'p1', 1).mortgage.reasonKey,
    'mobile.board.assetReasonInsufficientFunds'
  );

  // Bazuband pays base mortgage without 10% fee
  state.properties[6].ownerId = 'p2';
  state.properties[6].mortgaged = true;
  state.players[1].money = 500;
  const bazubandUnmort = getAssetControls(state, 'p2', 6);
  assert.equal(bazubandUnmort.mortgage.amount, bazubandUnmort.mortgageValue);
});
