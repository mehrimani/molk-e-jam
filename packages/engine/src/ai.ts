import { TILES } from '@molk/game-data';
import type { GameState } from '@molk/contracts';
import {
  canBuildOnTile,
  currentPlayer,
  dispatchIntent,
  type RngFn
} from './engine.ts';

/**
 * Local Offline AI Bot — runs 100% on-device (Browser or React Native) with zero server cost.
 */
export function stepAI(state: GameState, rng: RngFn = Math.random): boolean {
  if (state.phase === 'game_over') return false;

  if (state.phase === 'auction' && state.auction) {
    const auc = state.auction;
    const bidderId = auc.eligibleIds[auc.turnCursor];
    const bidder = state.players.find((p) => p.id === bidderId);
    if (!bidder || !bidder.isAI) return false;
    const tile = TILES[auc.tileId];
    const reserve = bidder.aiDifficulty === 'master' ? 140 : 180;
    const multiplier = bidder.aiDifficulty === 'master' ? 1.2 : 1.05;
    const maxWilling = Math.min(bidder.money - reserve, Math.floor((tile.price || 100) * multiplier));
    const nextBid = auc.highestBid === 0 ? 10 : auc.highestBid + 10;
    if (auc.highestBidderId !== bidder.id && nextBid <= maxWilling && nextBid >= 10) {
      return dispatchIntent(state, { type: 'PLACE_BID', playerId: bidder.id, amount: nextBid }, rng);
    }
    return dispatchIntent(state, { type: 'PASS_BID', playerId: bidder.id }, rng);
  }

  if (state.phase === 'duel_resolve' && state.activeDuel) {
    const d = state.activeDuel;
    const challenger = state.players.find((p) => p.id === d.challengerId)!;
    const opponent = state.players.find((p) => p.id === d.opponentId)!;

    // If AI opponent is losing and has Farrah reroll ready, spend it!
    if (opponent.isAI && opponent.farrahRerollReady && !d.opponentRerolled && d.opponentRoll <= d.challengerRoll && d.opponentRoll <= 3) {
      return dispatchIntent(state, { type: 'DUEL_FARRAH_REROLL', playerId: opponent.id }, rng);
    }
    if (challenger.isAI && challenger.farrahRerollReady && !d.challengerRerolled && d.challengerRoll <= d.opponentRoll && d.challengerRoll <= 3) {
      return dispatchIntent(state, { type: 'DUEL_FARRAH_REROLL', playerId: challenger.id }, rng);
    }
    if (challenger.isAI) {
      return dispatchIntent(state, { type: 'FINALIZE_DUEL' }, rng);
    }
    return false;
  }

  const player = currentPlayer(state);
  if (!player.isAI) return false;

  if (state.phase === 'pre_roll') {
    if (player.inJail) {
      if (player.tokenId === 'simurgh' && player.powerReady) {
        return dispatchIntent(state, { type: 'LEAVE_JAIL', method: 'simurgh' }, rng);
      }
      if (player.jailFreeCards.length > 0) {
        return dispatchIntent(state, { type: 'LEAVE_JAIL', method: 'card' }, rng);
      }
      if (player.money > 350 && player.jailTurns >= 1) {
        return dispatchIntent(state, { type: 'LEAVE_JAIL', method: 'pay' }, rng);
      }
    }

    for (const tile of TILES) {
      if (tile.type === 'property') {
        const check = canBuildOnTile(state, player.id, tile.id);
        if (check.ok && player.money - check.cost >= 220) {
          return dispatchIntent(state, { type: 'BUILD', tileId: tile.id }, rng);
        }
      }
    }
    return dispatchIntent(state, { type: 'START_ROLL' }, rng);
  }

  if (state.phase === 'dice_decision') {
    return dispatchIntent(state, { type: 'CONFIRM_DICE_MOVE' }, rng);
  }

  if (state.phase === 'landed_unowned') {
    const tile = TILES[player.position];
    const discount = state.mode === 'advanced' && player.tokenId === 'derafsh' && player.powerReady ? 20 : 0;
    const reserve = player.aiDifficulty === 'easy' ? 200 : 110;
    if (player.money - ((tile.price || 0) - discount) >= reserve) {
      return dispatchIntent(state, { type: 'BUY_PROPERTY' }, rng);
    }
    return dispatchIntent(state, { type: 'DECLINE_TO_AUCTION' }, rng);
  }

  if (state.phase === 'rent_decision' && state.pendingRent) {
    if (state.pendingRent.canUseGorz && state.pendingRent.amount >= 40) {
      return dispatchIntent(state, { type: 'RESOLVE_RENT', choice: 'gorz' }, rng);
    }
    if (state.pendingRent.ownerOnTile && state.pendingRent.amount >= 80) {
      return dispatchIntent(state, { type: 'RESOLVE_RENT', choice: 'duel_rent' }, rng);
    }
    return dispatchIntent(state, { type: 'RESOLVE_RENT', choice: 'pay' }, rng);
  }

  if (state.phase === 'card_drawn') {
    return dispatchIntent(state, { type: 'RESOLVE_CARD' }, rng);
  }

  if (state.phase === 'duel_offer') {
    return dispatchIntent(state, { type: 'OFFER_DUEL_DECISION', accept: player.money >= 140 }, rng);
  }

  if (state.phase === 'debt' && state.pendingDebt) {
    for (const [idStr, prop] of Object.entries(state.properties)) {
      if (prop.ownerId === player.id && !prop.mortgaged && prop.level === 0) {
        dispatchIntent(state, { type: 'TOGGLE_MORTGAGE', tileId: Number(idStr) }, rng);
        if (dispatchIntent(state, { type: 'SETTLE_DEBT' }, rng)) return true;
      }
    }
    for (const [idStr, prop] of Object.entries(state.properties)) {
      if (prop.ownerId === player.id && prop.level > 0) {
        dispatchIntent(state, { type: 'SELL_BUILDING', tileId: Number(idStr) }, rng);
        if (dispatchIntent(state, { type: 'SETTLE_DEBT' }, rng)) return true;
      }
    }
    if (!dispatchIntent(state, { type: 'SETTLE_DEBT' }, rng)) {
      return dispatchIntent(state, { type: 'DECLARE_BANKRUPTCY' }, rng);
    }
    return true;
  }

  if (state.phase === 'post_action') {
    return dispatchIntent(state, { type: 'END_TURN' }, rng);
  }

  return false;
}
