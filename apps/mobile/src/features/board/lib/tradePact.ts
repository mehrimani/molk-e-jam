import { TILES, type TileDef } from '@molk/game-data';
import type { GameState, PeacePact, PlayerState } from '@molk/contracts';

export const PACT_EARLY_BREAK_PENALTY = 100;
export const PACT_DURATION_ROUNDS = 3;

export type TradeTileEligibilityError =
  | 'not_found'
  | 'not_owned'
  | 'has_buildings'
  | 'mortgaged';

export type TradeValidationError =
  | 'player_not_found'
  | 'partner_not_found'
  | 'partner_bankrupt'
  | 'same_player'
  | 'invalid_offer_money'
  | 'invalid_request_money'
  | 'insufficient_offer_funds'
  | 'insufficient_request_funds'
  | 'empty_trade'
  | 'duplicate_tile'
  | 'offer_tile_not_owned'
  | 'offer_tile_has_buildings'
  | 'offer_tile_mortgaged'
  | 'request_tile_not_owned'
  | 'request_tile_has_buildings'
  | 'request_tile_mortgaged';

export interface TradeDraft {
  toId: string;
  offerMoney: number;
  requestMoney: number;
  offerTileIds: number[];
  requestTileIds: number[];
}

export interface TradeValidationResult {
  ok: boolean;
  errors: TradeValidationError[];
}

export interface ActivePactView {
  partnerId: string;
  partnerName: string;
  roundsRemaining: number;
}

export interface PactFormCheck {
  ok: boolean;
  reason?:
    | 'classic_mode'
    | 'same_player'
    | 'partner_not_found'
    | 'partner_bankrupt'
    | 'already_active';
}

export interface PactBreakCheck {
  ok: boolean;
  penalty: number;
  canAffordPenalty: boolean;
  willTriggerDebt: boolean;
  roundsRemaining: number;
  reason?: 'no_active_pact' | 'player_not_found';
}

function normalizeAsciiDigits(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= 0x06f0 && code <= 0x06f9) {
      out += String.fromCharCode(code - 0x06f0 + 48);
    } else if (code >= 0x0660 && code <= 0x0669) {
      out += String.fromCharCode(code - 0x0660 + 48);
    } else {
      out += input[i];
    }
  }
  return out;
}

export function parseGoldAmount(raw: string): number | null {
  const cleaned = normalizeAsciiDigits(raw).trim().replace(/[,\u066C\s]/g, '');
  if (cleaned === '') return 0;
  if (!/^\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isSafeInteger(value) || value < 0) return null;
  return value;
}

export function getTradeablePartners(state: GameState, playerId: string): PlayerState[] {
  return state.players.filter((p) => !p.bankrupt && p.id !== playerId);
}

export function checkTileEligibleForTrade(
  state: GameState,
  ownerId: string,
  tileId: number
): { ok: boolean; reason?: TradeTileEligibilityError } {
  const tile = TILES[tileId];
  const prop = state.properties[tileId];
  if (!tile || !prop) return { ok: false, reason: 'not_found' };
  if (prop.ownerId !== ownerId) return { ok: false, reason: 'not_owned' };
  if (prop.level > 0) return { ok: false, reason: 'has_buildings' };
  if (prop.mortgaged) return { ok: false, reason: 'mortgaged' };
  return { ok: true };
}

export function getTradeableTiles(state: GameState, ownerId: string): TileDef[] {
  return TILES.filter((tile) => checkTileEligibleForTrade(state, ownerId, tile.id).ok);
}

function validateSideTiles(
  state: GameState,
  ownerId: string,
  tileIds: number[],
  prefix: 'offer_tile' | 'request_tile',
  errors: TradeValidationError[],
  seen: Set<number>
): void {
  for (const id of tileIds) {
    if (seen.has(id)) {
      if (!errors.includes('duplicate_tile')) errors.push('duplicate_tile');
      continue;
    }
    seen.add(id);
    const check = checkTileEligibleForTrade(state, ownerId, id);
    if (!check.ok) {
      const code: TradeValidationError =
        check.reason === 'has_buildings'
          ? `${prefix}_has_buildings`
          : check.reason === 'mortgaged'
            ? `${prefix}_mortgaged`
            : `${prefix}_not_owned`;
      if (!errors.includes(code)) errors.push(code);
    }
  }
}

export function validateTradeDraft(
  state: GameState,
  playerId: string,
  draft: TradeDraft
): TradeValidationResult {
  const errors: TradeValidationError[] = [];
  const player = state.players.find((p) => p.id === playerId);
  const partner = state.players.find((p) => p.id === draft.toId);

  if (!player) errors.push('player_not_found');
  if (!partner) errors.push('partner_not_found');
  else if (partner.bankrupt) errors.push('partner_bankrupt');
  if (player && partner && player.id === partner.id) errors.push('same_player');

  const offerValid = Number.isInteger(draft.offerMoney) && draft.offerMoney >= 0;
  const requestValid = Number.isInteger(draft.requestMoney) && draft.requestMoney >= 0;
  if (!offerValid) errors.push('invalid_offer_money');
  if (!requestValid) errors.push('invalid_request_money');

  if (player && offerValid && draft.offerMoney > player.money) {
    errors.push('insufficient_offer_funds');
  }
  if (partner && requestValid && draft.requestMoney > partner.money) {
    errors.push('insufficient_request_funds');
  }

  const seen = new Set<number>();
  validateSideTiles(state, playerId, draft.offerTileIds, 'offer_tile', errors, seen);
  if (partner) {
    validateSideTiles(state, partner.id, draft.requestTileIds, 'request_tile', errors, seen);
  }

  const hasValue =
    (offerValid && draft.offerMoney > 0) ||
    (requestValid && draft.requestMoney > 0) ||
    draft.offerTileIds.length > 0 ||
    draft.requestTileIds.length > 0;
  if (!hasValue) errors.push('empty_trade');

  return { ok: errors.length === 0, errors };
}

export function findActivePact(
  state: GameState,
  playerAId: string,
  playerBId: string
): PeacePact | null {
  return (
    state.pacts.find(
      (p) =>
        p.roundsRemaining > 0 &&
        ((p.p1 === playerAId && p.p2 === playerBId) || (p.p1 === playerBId && p.p2 === playerAId))
    ) ?? null
  );
}

export function getActivePactsForPlayer(state: GameState, playerId: string): ActivePactView[] {
  const result: ActivePactView[] = [];
  for (const pact of state.pacts) {
    if (pact.roundsRemaining <= 0) continue;
    if (pact.p1 !== playerId && pact.p2 !== playerId) continue;
    const partnerId = pact.p1 === playerId ? pact.p2 : pact.p1;
    const partner = state.players.find((p) => p.id === partnerId);
    if (!partner) continue;
    result.push({
      partnerId,
      partnerName: partner.name,
      roundsRemaining: pact.roundsRemaining
    });
  }
  return result;
}

export function canFormPact(state: GameState, playerId: string, partnerId: string): PactFormCheck {
  if (state.mode !== 'advanced') return { ok: false, reason: 'classic_mode' };
  if (playerId === partnerId) return { ok: false, reason: 'same_player' };
  const partner = state.players.find((p) => p.id === partnerId);
  if (!partner) return { ok: false, reason: 'partner_not_found' };
  if (partner.bankrupt) return { ok: false, reason: 'partner_bankrupt' };
  if (findActivePact(state, playerId, partnerId)) return { ok: false, reason: 'already_active' };
  return { ok: true };
}

export function evaluateBreakPact(
  state: GameState,
  playerId: string,
  partnerId: string
): PactBreakCheck {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) {
    return {
      ok: false,
      penalty: PACT_EARLY_BREAK_PENALTY,
      canAffordPenalty: false,
      willTriggerDebt: false,
      roundsRemaining: 0,
      reason: 'player_not_found'
    };
  }
  const pact = findActivePact(state, playerId, partnerId);
  if (!pact) {
    return {
      ok: false,
      penalty: PACT_EARLY_BREAK_PENALTY,
      canAffordPenalty: false,
      willTriggerDebt: false,
      roundsRemaining: 0,
      reason: 'no_active_pact'
    };
  }
  const canAffordPenalty = player.money >= PACT_EARLY_BREAK_PENALTY;
  return {
    ok: true,
    penalty: PACT_EARLY_BREAK_PENALTY,
    canAffordPenalty,
    willTriggerDebt: !canAffordPenalty,
    roundsRemaining: pact.roundsRemaining
  };
}
