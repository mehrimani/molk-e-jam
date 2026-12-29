import {
  CHANCE_CARDS,
  CHEST_CARDS,
  TILES,
  TOKENS,
  type CardDef,
  type TileDef
} from '@molk/game-data';
import type {
  GameMode,
  GameState,
  LogEntry,
  PlayerIntent,
  PlayerSetupInput,
  PlayerState,
  StandingEntry
} from '@molk/contracts';

export const SANCTUARY_TILES = new Set<number>([0, 10, 20]);
export const RAILROAD_TILES = [5, 15, 25, 35] as const;
export const UTILITY_TILES = [12, 28] as const;
export const MAX_CYCLES = 12;
export const TARGET_FARRAH_BADGES = 3;

export type RngFn = () => number;

function shuffle<T>(items: T[], rng: RngFn): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function cloneCard(card: CardDef, deckType: 'chance' | 'chest') {
  return { ...card, deckType };
}

export function getGroupTiles(group: string): TileDef[] {
  return TILES.filter((t) => t.group === group);
}

export function hasMonopoly(state: GameState, playerId: string, group?: string): boolean {
  if (!group || group === 'railroad' || group === 'utility') return false;
  return getGroupTiles(group).every((t) => state.properties[t.id]?.ownerId === playerId);
}

export function hasAnyMortgagedInGroup(state: GameState, group: string): boolean {
  return getGroupTiles(group).some((t) => state.properties[t.id]?.mortgaged);
}

export function countOwnedByGroup(state: GameState, playerId: string, group: string): number {
  return getGroupTiles(group).filter(
    (t) => state.properties[t.id]?.ownerId === playerId && !state.properties[t.id]?.mortgaged
  ).length;
}

export function hasActivePact(state: GameState, p1Id: string, p2Id: string): boolean {
  return state.pacts.some(
    (p) =>
      p.roundsRemaining > 0 &&
      ((p.p1 === p1Id && p.p2 === p2Id) || (p.p1 === p2Id && p.p2 === p1Id))
  );
}

export function getActivePlayers(state: GameState): PlayerState[] {
  return state.players.filter((p) => !p.bankrupt);
}

export function currentPlayer(state: GameState): PlayerState {
  return state.players[state.currentPlayerIndex];
}

function isGameOver(state: GameState): boolean {
  return state.phase === 'game_over';
}

function addLog(state: GameState, text: string, type: LogEntry['type'] = 'info'): void {
  state.logs.unshift({
    id: ++state.logCounter,
    cycle: state.cycle,
    text,
    type
  });
  if (state.logs.length > 150) {
    state.logs.length = 150;
  }
}

function rollDie(rng: RngFn): number {
  return Math.floor(rng() * 6) + 1;
}

export function createGame(options: {
  players: PlayerSetupInput[];
  mode?: GameMode;
  rng?: RngFn;
}): GameState {
  const { players, mode = 'advanced', rng = Math.random } = options;
  if (!players || players.length < 2 || players.length > 6) {
    throw new Error('تعداد بازیکنان باید بین ۲ تا ۶ نفر باشد.');
  }

  const properties: GameState['properties'] = {};
  for (const tile of TILES) {
    if (tile.type === 'property' || tile.type === 'railroad' || tile.type === 'utility') {
      properties[tile.id] = {
        ownerId: null,
        level: 0,
        mortgaged: false,
        fortAwarded: false
      };
    }
  }

  const initializedPlayers: PlayerState[] = players.map((p, idx) => ({
    id: p.id || `p${idx + 1}`,
    name: p.name || `پهلوان ${idx + 1}`,
    tokenId: p.tokenId || TOKENS[idx].id,
    isAI: Boolean(p.isAI),
    aiDifficulty: p.aiDifficulty || 'normal',
    connected: true,
    money: 1500,
    position: 0,
    inJail: false,
    jailTurns: 0,
    jailFreeCards: [],
    taxImmunity: 0,
    haftKhan: 0,
    farrahBadges: 0,
    firstFortressBuilt: false,
    farrahRerollReady: mode === 'advanced',
    powerReady: mode === 'advanced',
    lapCount: 0,
    mazandaranBonusThisLap: false,
    bankrupt: false
  }));

  const state: GameState = {
    mode,
    players: initializedPlayers,
    currentPlayerIndex: 0,
    cycleAnchorId: initializedPlayers[0].id,
    cycle: 1,
    doublesStreak: 0,
    rolledDoublesThisTurn: false,
    lastDice: [1, 1],
    lastMoveTotal: 2,
    movementShift: 0,
    properties,
    bankSupply: {
      caravanserais: 32,
      fortresses: 12
    },
    pacts: [],
    decks: {
      chance: shuffle(
        CHANCE_CARDS.map((c) => cloneCard(c, 'chance')),
        rng
      ),
      chest: shuffle(
        CHEST_CARDS.map((c) => cloneCard(c, 'chest')),
        rng
      )
    },
    phase: 'pre_roll',
    pendingTileId: null,
    pendingRent: null,
    pendingCard: null,
    pendingDuel: null,
    activeDuel: null,
    pendingDebt: null,
    auction: null,
    peekModal: null,
    winner: null,
    logs: [],
    logCounter: 0
  };

  addLog(
    state,
    `بازی «مُلکِ جَم» در حالت ${mode === 'advanced' ? 'پیشرفته (هفت‌خوان و فَرّه)' : 'کلاسیک'} با ${initializedPlayers.length} پهلوان آغاز شد.`,
    'system'
  );
  return state;
}

export function calculateRent(
  state: GameState,
  tileId: number,
  diceSum: number,
  options: { payerId?: string; railroadMult?: number; utilityDiceMult?: number } = {}
): number {
  const tile = TILES[tileId];
  const prop = state.properties[tileId];
  if (!prop || !prop.ownerId || prop.mortgaged) return 0;
  if (options.payerId && hasActivePact(state, prop.ownerId, options.payerId)) return 0;

  if (tile.type === 'railroad') {
    const count = countOwnedByGroup(state, prop.ownerId, 'railroad');
    const base = 25 * Math.pow(2, Math.max(0, count - 1));
    return base * (options.railroadMult || 1);
  }

  if (tile.type === 'utility') {
    if (options.utilityDiceMult) return diceSum * options.utilityDiceMult;
    const count = countOwnedByGroup(state, prop.ownerId, 'utility');
    return diceSum * (count >= 2 ? 10 : 4);
  }

  if (tile.type === 'property' && tile.rents) {
    if (prop.level > 0) return tile.rents[prop.level];
    const monopoly =
      hasMonopoly(state, prop.ownerId, tile.group) &&
      tile.group !== undefined &&
      !hasAnyMortgagedInGroup(state, tile.group);
    return tile.rents[0] * (monopoly ? 2 : 1);
  }

  return 0;
}

export function calculatePlayerNetWorth(state: GameState, player: PlayerState): number {
  if (player.bankrupt) return 0;
  let total = player.money;
  for (const [idStr, prop] of Object.entries(state.properties)) {
    if (prop.ownerId === player.id) {
      const tile = TILES[Number(idStr)];
      total += prop.mortgaged ? tile.mortgage || 0 : tile.price || 0;
      if (prop.level > 0 && tile.buildCost) {
        total += prop.level * tile.buildCost;
      }
    }
  }
  if (state.mode === 'advanced') {
    total += player.farrahBadges * 300;
  }
  return total;
}

export function buildStandings(state: GameState): StandingEntry[] {
  return state.players
    .map((p) => ({
      playerId: p.id,
      name: p.name,
      tokenId: p.tokenId,
      bankrupt: p.bankrupt,
      farrahBadges: p.farrahBadges,
      money: p.money,
      netWorth: calculatePlayerNetWorth(state, p)
    }))
    .sort((a, b) => {
      if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
      return b.netWorth - a.netWorth;
    });
}

function checkVictory(state: GameState): boolean {
  if (state.phase === 'game_over') return true;
  const active = getActivePlayers(state);
  if (active.length === 1) {
    state.phase = 'game_over';
    state.winner = {
      playerId: active[0].id,
      reason: 'تنها پهلوان باقی‌مانده در میدان (سلطهٔ کامل)',
      standings: buildStandings(state)
    };
    addLog(state, `👑 ${active[0].name} به عنوان آخرین پهلوان پیروز میدان شد!`, 'victory');
    return true;
  }

  if (state.mode === 'advanced') {
    const farrahWinner = active.find((p) => p.farrahBadges >= TARGET_FARRAH_BADGES);
    if (farrahWinner) {
      state.phase = 'game_over';
      state.winner = {
        playerId: farrahWinner.id,
        reason: `کسب ${TARGET_FARRAH_BADGES} نشانِ فَرّهٔ ایزدی (شهریارِ فَرّهمند)`,
        standings: buildStandings(state)
      };
      addLog(state, `👑 ${farrahWinner.name} با کسب ۳ نشانِ فَرّهٔ ایزدی، شهریارِ مُلکِ جَم شد!`, 'victory');
      return true;
    }

    if (state.cycle > MAX_CYCLES) {
      const standings = buildStandings(state);
      state.phase = 'game_over';
      state.winner = {
        playerId: standings[0].playerId,
        reason: `پایان ${MAX_CYCLES} چرخهٔ سپهرِ کیانی (بیشترین ثروت و فَرّه)`,
        standings
      };
      addLog(state, `👑 با پایان چرخهٔ دوازدهم سپهرِ کیانی، ${standings[0].name} پیروز بازی شد!`, 'victory');
      return true;
    }
  }
  return false;
}

function grantGoSalary(state: GameState, player: PlayerState): void {
  const bonus = state.mode === 'advanced' && player.tokenId === 'taj' ? 240 : 200;
  player.money += bonus;
  player.lapCount += 1;
  player.mazandaranBonusThisLap = false;
  if (state.mode === 'advanced') {
    player.farrahRerollReady = true;
    player.powerReady = true;
  }
  addLog(state, `🌸 ${player.name} از درگاهِ نوروز گذشت و ${bonus} زرِ کیانی گرفت (فَرّه شارژ شد).`, 'good');

  if (player.id === state.cycleAnchorId) {
    state.cycle += 1;
    addLog(state, `🌀 چرخهٔ سپهرِ کیانی به دور ${Math.min(state.cycle, MAX_CYCLES)} رسید.`, 'system');
  }
}

function findEligibleFreeCaravanseraiTile(state: GameState, playerId: string): TileDef | null {
  for (const tile of TILES) {
    if (tile.type !== 'property' || !tile.group) continue;
    if (!hasMonopoly(state, playerId, tile.group) || hasAnyMortgagedInGroup(state, tile.group)) continue;
    const prop = state.properties[tile.id];
    if (prop.level >= 4) continue;
    const minLevel = Math.min(...getGroupTiles(tile.group).map((t) => state.properties[t.id].level));
    if (prop.level === minLevel) return tile;
  }
  return null;
}

function advanceHaftKhan(state: GameState, player: PlayerState, reasonText: string): void {
  if (state.mode !== 'advanced' || player.bankrupt) return;
  player.haftKhan += 1;
  addLog(state, `⚔️ ${player.name} در مسیر هفت‌خوان صعود کرد (${player.haftKhan}/۷): ${reasonText}`, 'epic');

  if (player.haftKhan === 4) {
    player.money += 100;
    player.taxImmunity += 1;
    addLog(state, `✨ پاداش خوان چهارم برای ${player.name}: ۱۰۰ زر و ۱ کارت مصونیت از مالیات!`, 'good');
  } else if (player.haftKhan >= 7) {
    player.haftKhan = 0;
    player.farrahBadges += 1;
    addLog(state, `🌟 ${player.name} دیو سپید را شکست داد! +۱ نشان فَرّهٔ ایزدی (${player.farrahBadges}/۳)`, 'victory');

    const buildable = findEligibleFreeCaravanseraiTile(state, player.id);
    if (buildable && state.bankSupply.caravanserais > 0) {
      state.properties[buildable.id].level += 1;
      state.bankSupply.caravanserais -= 1;
      addLog(state, `🏛️ پاداش خوان هفتم: ساخت رایگان ۱ کاروانسرا در «${buildable.name}»!`, 'good');
    } else {
      player.money += 50;
      addLog(state, `💰 پاداش جایگزین خوان هفتم: ۵۰ زرِ کیانی دریافت شد.`, 'good');
    }
    checkVictory(state);
  }
}

function sendToJail(state: GameState, player: PlayerState, reasonText: string): void {
  player.position = 10;
  player.inJail = true;
  player.jailTurns = 0;
  state.doublesStreak = 0;
  state.rolledDoublesThisTurn = false;
  addLog(state, `⛓️ ${player.name} به چاهِ بیژن افتاد (${reasonText}).`, 'warn');
  if (state.phase !== 'game_over') {
    state.phase = 'post_action';
  }
}

function applyPayment(
  state: GameState,
  payer: PlayerState,
  amount: number,
  creditorId: string | null = null,
  reason = ''
): boolean {
  if (amount <= 0) return true;
  if (payer.money >= amount) {
    payer.money -= amount;
    if (creditorId) {
      const creditor = state.players.find((p) => p.id === creditorId);
      if (creditor && !creditor.bankrupt) creditor.money += amount;
    }
    return true;
  }

  state.pendingDebt = {
    debtorId: payer.id,
    creditorId,
    amount,
    reason
  };
  state.phase = 'debt';
  addLog(
    state,
    `⚠️ ${payer.name} برای پرداخت ${amount} زر (${reason}) نیاز به نقدینگی دارد (نقد فعلی: ${payer.money} زر).`,
    'warn'
  );
  return false;
}

function checkDuelEligibility(state: GameState): void {
  if (state.mode !== 'advanced' || state.phase !== 'post_action') return;
  const player = currentPlayer(state);
  if (player.inJail || SANCTUARY_TILES.has(player.position)) return;

  const opponentsHere = getActivePlayers(state).filter(
    (p) => p.id !== player.id && !p.inJail && p.position === player.position
  );
  if (opponentsHere.length > 0) {
    state.pendingDuel = {
      challengerId: player.id,
      opponentIds: opponentsHere.map((o) => o.id),
      tileId: player.position,
      stakeType: 'gold50',
      rentAmount: 0
    };
    state.phase = 'duel_offer';
  }
}

function beginActiveDuel(
  state: GameState,
  challengerId: string,
  opponentId: string,
  tileId: number,
  stakeType: 'gold50' | 'rent_waiver',
  rentAmount: number,
  rng: RngFn
): void {
  const cRoll = rollDie(rng);
  const oRoll = rollDie(rng);
  state.activeDuel = {
    challengerId,
    opponentId,
    tileId,
    stakeType,
    rentAmount,
    challengerRoll: cRoll,
    opponentRoll: oRoll,
    challengerRerolled: false,
    opponentRerolled: false
  };
  state.phase = 'duel_resolve';
  const c = state.players.find((p) => p.id === challengerId)!;
  const o = state.players.find((p) => p.id === opponentId)!;
  addLog(
    state,
    `⚔️ رَزمِ پهلوانی در «${TILES[tileId].name}» آغاز شد! ${c.name} (${cRoll}) در برابر ${o.name} (${oRoll}).`,
    'epic'
  );
}

function resolveLanding(
  state: GameState,
  player: PlayerState,
  tileId: number,
  rng: RngFn,
  specialRentOptions: { utilityRoll?: number; railroadMult?: number; utilityDiceMult?: number } = {}
): void {
  const tile = TILES[tileId];
  state.pendingTileId = tileId;

  if (tile.isMazandaran && state.mode === 'advanced' && !player.mazandaranBonusThisLap) {
    player.mazandaranBonusThisLap = true;
    advanceHaftKhan(state, player, 'ورود به بیشهٔ مازندران');
    if (state.phase === 'game_over') return;
  }

  if (tile.type === 'go' || tile.type === 'jail' || tile.type === 'free') {
    if (tile.type === 'free') addLog(state, `🛡️ ${player.name} در «خوانِ رستم» استراحت کرد.`, 'info');
    state.phase = 'post_action';
    checkDuelEligibility(state);
    return;
  }

  if (tile.type === 'go_jail') {
    sendToJail(state, player, 'افتادن در کمینگاهِ شغاد');
    return;
  }

  if (tile.type === 'tax') {
    const amount = tile.amount || 0;
    if (state.mode === 'advanced' && player.tokenId === 'siavash' && player.powerReady) {
      player.powerReady = false;
      addLog(state, `🔥 ${player.name} با «گذر از آتش» سیاوش بی‌گزند از پرداخت ${amount} زر (${tile.name}) معاف شد!`, 'good');
      state.phase = 'post_action';
      checkDuelEligibility(state);
      return;
    }
    if (state.mode === 'advanced' && player.taxImmunity > 0) {
      player.taxImmunity -= 1;
      addLog(state, `📜 ${player.name} با کارت «مصونیت از مالیات» از پرداخت ${amount} زر معاف شد!`, 'good');
      state.phase = 'post_action';
      checkDuelEligibility(state);
      return;
    }
    addLog(state, `💸 ${player.name} در «${tile.name}» مبلغ ${amount} زر خراج داد.`, 'warn');
    if (applyPayment(state, player, amount, null, tile.name)) {
      state.phase = 'post_action';
      checkDuelEligibility(state);
    }
    return;
  }

  if (tile.type === 'chance' || tile.type === 'chest') {
    drawCard(state, tile.type, rng);
    return;
  }

  if (tile.type === 'property' || tile.type === 'railroad' || tile.type === 'utility') {
    const prop = state.properties[tileId];
    if (!prop.ownerId) {
      addLog(state, `📍 ${player.name} به سرزمین آزاد «${tile.name}» (${tile.price} زر) رسید.`, 'info');
      state.phase = 'landed_unowned';
      return;
    }

    if (prop.ownerId === player.id) {
      addLog(state, `🏡 ${player.name} در سرزمین خود «${tile.name}» فرود آمد.`, 'info');
      state.phase = 'post_action';
      checkDuelEligibility(state);
      return;
    }

    if (prop.mortgaged) {
      addLog(state, `📄 «${tile.name}» در رهن است؛ راهداری پرداخت نمی‌شود.`, 'info');
      state.phase = 'post_action';
      checkDuelEligibility(state);
      return;
    }

    if (hasActivePact(state, prop.ownerId, player.id)) {
      addLog(state, `🤝 به دلیل «درفشِ صلح و پیمان»، ${player.name} در «${tile.name}» راهداری نمی‌دهد!`, 'good');
      state.phase = 'post_action';
      checkDuelEligibility(state);
      return;
    }

    const diceForUtility = specialRentOptions.utilityRoll || state.lastMoveTotal;
    const rent = calculateRent(state, tileId, diceForUtility, {
      payerId: player.id,
      railroadMult: specialRentOptions.railroadMult || 1,
      utilityDiceMult: specialRentOptions.utilityDiceMult || 0
    });
    const owner = state.players.find((p) => p.id === prop.ownerId)!;

    const canUseGorz =
      state.mode === 'advanced' &&
      player.tokenId === 'gorz' &&
      player.powerReady &&
      prop.level < 5 &&
      rent > 0;
    const ownerOnTile =
      state.mode === 'advanced' &&
      !owner.bankrupt &&
      !owner.inJail &&
      owner.position === tileId &&
      !SANCTUARY_TILES.has(tileId);

    if (canUseGorz || ownerOnTile) {
      state.pendingRent = {
        tileId,
        ownerId: owner.id,
        amount: rent,
        canUseGorz,
        ownerOnTile
      };
      state.phase = 'rent_decision';
      return;
    }

    addLog(state, `💰 ${player.name} مبلغ ${rent} زر راهداری «${tile.name}» به ${owner.name} پرداخت کرد.`, 'warn');
    if (applyPayment(state, player, rent, owner.id, `راهداری ${tile.name}`)) {
      state.phase = 'post_action';
      checkDuelEligibility(state);
    }
  }
}

function movePlayerTo(
  state: GameState,
  player: PlayerState,
  targetId: number,
  rng: RngFn,
  collectGo = true
): void {
  const oldPos = player.position;
  if (collectGo && (targetId < oldPos || targetId === 0)) {
    grantGoSalary(state, player);
  }
  player.position = targetId;
  if (checkVictory(state)) return;
  resolveLanding(state, player, targetId, rng);
}

function movePlayerSteps(state: GameState, player: PlayerState, steps: number, rng: RngFn): void {
  state.lastMoveTotal = steps;
  const raw = player.position + steps;
  if (steps > 0 && raw >= 40) {
    grantGoSalary(state, player);
  }
  player.position = ((raw % 40) + 40) % 40;
  if (checkVictory(state)) return;
  resolveLanding(state, player, player.position, rng);
}

function drawCard(state: GameState, deckType: 'chance' | 'chest', rng: RngFn): void {
  const deck = state.decks[deckType];
  if (deck.length === 0) {
    const base = deckType === 'chance' ? CHANCE_CARDS : CHEST_CARDS;
    state.decks[deckType] = shuffle(
      base.map((c) => cloneCard(c, deckType)),
      rng
    );
  }
  const card = state.decks[deckType].shift()!;
  const player = currentPlayer(state);
  const canSwap =
    deckType === 'chance' &&
    state.mode === 'advanced' &&
    player.tokenId === 'simurgh' &&
    player.powerReady;

  state.pendingCard = { card, deckType, canSwap };
  state.phase = 'card_drawn';
  addLog(
    state,
    `🃏 ${player.name} کارت ${deckType === 'chance' ? '«پیکِ سروش»' : '«گنج‌نامه و داد»'} کشید: ${card.title}`,
    'info'
  );
}

export function canBuildOnTile(
  state: GameState,
  playerId: string,
  tileId: number
): { ok: boolean; reason?: string; cost: number; kavehDiscount: number } {
  const tile = TILES[tileId];
  if (!tile || tile.type !== 'property' || !tile.group || !tile.buildCost) {
    return { ok: false, reason: 'سرزمین قابل ساخت نیست.', cost: 0, kavehDiscount: 0 };
  }
  const prop = state.properties[tileId];
  if (prop.ownerId !== playerId) return { ok: false, reason: 'مرزبان این سرزمین نیستید.', cost: 0, kavehDiscount: 0 };
  if (!hasMonopoly(state, playerId, tile.group)) {
    return { ok: false, reason: 'تمام سرزمین‌های این گروه رنگی را ندارید.', cost: 0, kavehDiscount: 0 };
  }
  if (hasAnyMortgagedInGroup(state, tile.group)) {
    return { ok: false, reason: 'یکی از املاک این گروه در رهن است.', cost: 0, kavehDiscount: 0 };
  }
  if (prop.level >= 5) return { ok: false, reason: 'دژِ شاهی قبلاً ساخته شده است.', cost: 0, kavehDiscount: 0 };

  const minLevel = Math.min(...getGroupTiles(tile.group).map((t) => state.properties[t.id].level));
  if (prop.level > minLevel) {
    return { ok: false, reason: 'طبق قانون ساخت متوازن، ابتدا سرزمین‌های کم‌بناتر را ارتقا دهید.', cost: 0, kavehDiscount: 0 };
  }
  if (prop.level < 4 && state.bankSupply.caravanserais <= 0) {
    return { ok: false, reason: 'کاروانسراهای بانک تمام شده است.', cost: 0, kavehDiscount: 0 };
  }
  if (prop.level === 4 && state.bankSupply.fortresses <= 0) {
    return { ok: false, reason: 'دژهای شاهی بانک تمام شده است.', cost: 0, kavehDiscount: 0 };
  }

  const player = state.players.find((p) => p.id === playerId)!;
  const kavehDiscount = state.mode === 'advanced' && player.tokenId === 'kaveh' && player.powerReady ? 25 : 0;
  const cost = Math.max(10, tile.buildCost - kavehDiscount);

  if (player.money < cost) {
    return { ok: false, reason: `نقدینگی کافی نیست (${cost} زر لازم است).`, cost, kavehDiscount };
  }
  return { ok: true, cost, kavehDiscount };
}

function advanceAuctionCursor(state: GameState): void {
  const auc = state.auction!;
  const remaining = auc.eligibleIds.filter((id) => !auc.passedIds.includes(id));
  if (remaining.length <= 1 && auc.highestBidderId) {
    finalizeAuction(state);
    return;
  }
  for (let step = 1; step <= auc.eligibleIds.length; step++) {
    const nextIdx = (auc.turnCursor + step) % auc.eligibleIds.length;
    if (!auc.passedIds.includes(auc.eligibleIds[nextIdx])) {
      auc.turnCursor = nextIdx;
      return;
    }
  }
}

function finalizeAuction(state: GameState): void {
  const auc = state.auction!;
  const tile = TILES[auc.tileId];
  if (auc.highestBidderId) {
    const winner = state.players.find((p) => p.id === auc.highestBidderId)!;
    const useDerafsh = state.mode === 'advanced' && winner.tokenId === 'derafsh' && winner.powerReady;
    const cost = Math.max(0, auc.highestBid - (useDerafsh ? 20 : 0));
    winner.money -= cost;
    if (useDerafsh) winner.powerReady = false;
    state.properties[tile.id].ownerId = winner.id;
    addLog(state, `🔨 ${winner.name} در مزایده «${tile.name}» را به قیمت ${cost} زر برنده شد!`, 'good');
  } else {
    addLog(state, `🔨 مزایدهٔ «${tile.name}» بدون خریدار پایان یافت.`, 'info');
  }
  state.auction = null;
  state.phase = 'post_action';
  checkDuelEligibility(state);
}

function advanceTurn(state: GameState): void {
  if (state.phase === 'game_over') return;
  const prevPlayer = currentPlayer(state);

  for (let i = state.pacts.length - 1; i >= 0; i--) {
    if (state.pacts[i].p1 === prevPlayer.id) {
      state.pacts[i].roundsRemaining -= 1;
      if (state.pacts[i].roundsRemaining <= 0) {
        const pA = state.players.find((p) => p.id === state.pacts[i].p1)!;
        const pB = state.players.find((p) => p.id === state.pacts[i].p2)!;
        addLog(state, `🕊️ مدت درفشِ صلح و پیمان میان ${pA.name} و ${pB.name} به پایان رسید.`, 'info');
        state.pacts.splice(i, 1);
      }
    }
  }

  state.doublesStreak = 0;
  state.rolledDoublesThisTurn = false;
  state.pendingTileId = null;
  state.pendingRent = null;
  state.pendingCard = null;
  state.pendingDuel = null;
  state.activeDuel = null;
  state.peekModal = null;

  const total = state.players.length;
  for (let step = 1; step <= total; step++) {
    const idx = (state.currentPlayerIndex + step) % total;
    if (!state.players[idx].bankrupt) {
      state.currentPlayerIndex = idx;
      break;
    }
  }

  if (!checkVictory(state)) {
    state.phase = 'pre_roll';
  }
}

export function dispatchIntent(state: GameState, intent: PlayerIntent, rng: RngFn = Math.random): boolean {
  if (state.phase === 'game_over') return false;
  const player = currentPlayer(state);

  switch (intent.type) {
    case 'START_ROLL': {
      if (state.phase !== 'pre_roll') return false;
      const d1 = rollDie(rng);
      const d2 = rollDie(rng);
      state.lastDice = [d1, d2];
      state.movementShift = 0;
      const isDoubles = d1 === d2;

      if (player.inJail) {
        addLog(state, `🎲 ${player.name} برای آزادی از چاهِ بیژن تاس ریخت: ${d1} و ${d2}`, 'info');
        if (isDoubles) {
          player.inJail = false;
          player.jailTurns = 0;
          state.rolledDoublesThisTurn = false;
          addLog(state, `🔓 جفت آمد! ${player.name} از چاهِ بیژن رهایی یافت و ${d1 + d2} خانه حرکت می‌کند.`, 'good');
          movePlayerSteps(state, player, d1 + d2, rng);
          return true;
        }
        player.jailTurns += 1;
        if (player.jailTurns >= 3) {
          player.inJail = false;
          player.jailTurns = 0;
          addLog(state, `⛓️ نوبت سوم در چاه! ${player.name} ۵۰ زر می‌پردازد و حرکت می‌کند.`, 'warn');
          if (applyPayment(state, player, 50, null, 'جریمه خروج اجباری از چاه بیژن')) {
            movePlayerSteps(state, player, d1 + d2, rng);
          }
          return true;
        }
        addLog(state, `🔒 جفت نیامد (${player.jailTurns}/۳). ${player.name} در چاهِ بیژن می‌ماند.`, 'info');
        state.phase = 'post_action';
        return true;
      }

      if (isDoubles) {
        state.doublesStreak += 1;
        state.rolledDoublesThisTurn = true;
      } else {
        state.doublesStreak = 0;
        state.rolledDoublesThisTurn = false;
      }

      addLog(state, `🎲 ${player.name} تاس ریخت: ${d1} و ${d2} (مجموع ${d1 + d2})${isDoubles ? ' — جفت!' : ''}`, 'info');

      if (state.doublesStreak >= 3) {
        sendToJail(state, player, 'سه جفت پیاپی');
        return true;
      }

      const canReroll = state.mode === 'advanced' && player.farrahRerollReady;
      const canRakhsh = state.mode === 'advanced' && player.tokenId === 'rakhsh' && player.powerReady;
      if (canReroll || canRakhsh) {
        state.phase = 'dice_decision';
        return true;
      }

      movePlayerSteps(state, player, d1 + d2, rng);
      return true;
    }

    case 'USE_FARRAH_REROLL': {
      if (state.phase !== 'dice_decision' || !player.farrahRerollReady) return false;
      const newVal = rollDie(rng);
      state.lastDice[intent.dieIndex] = newVal;
      player.farrahRerollReady = false;

      const isDoubles = state.lastDice[0] === state.lastDice[1];
      if (isDoubles && !state.rolledDoublesThisTurn) {
        state.doublesStreak += 1;
        state.rolledDoublesThisTurn = true;
      } else if (!isDoubles && state.rolledDoublesThisTurn) {
        state.doublesStreak = Math.max(0, state.doublesStreak - 1);
        state.rolledDoublesThisTurn = false;
      }

      addLog(
        state,
        `✨ ${player.name} توکنِ فَرّه را خرج کرد و تاس ${intent.dieIndex + 1} را بازپرتاب نمود: [${state.lastDice[0]}, ${state.lastDice[1]}]`,
        'epic'
      );
      if (state.doublesStreak >= 3) sendToJail(state, player, 'سه جفت پیاپی');
      return true;
    }

    case 'USE_RAKHSH_SHIFT': {
      if (state.phase !== 'dice_decision' || player.tokenId !== 'rakhsh' || !player.powerReady) return false;
      player.powerReady = false;
      state.movementShift = intent.delta;
      addLog(state, `🐎 ${player.name} قابلیت «تاختِ بی‌امان» رخش را فعال کرد (${intent.delta > 0 ? '+۱' : '-۱'} خانه).`, 'epic');
      return true;
    }

    case 'CONFIRM_DICE_MOVE': {
      if (state.phase !== 'dice_decision') return false;
      const total = Math.max(1, state.lastDice[0] + state.lastDice[1] + state.movementShift);
      state.movementShift = 0;
      movePlayerSteps(state, player, total, rng);
      return true;
    }

    case 'BUY_PROPERTY': {
      if (state.phase !== 'landed_unowned') return false;
      const tile = TILES[player.position];
      const prop = state.properties[tile.id];
      if (!tile.price || prop.ownerId) return false;

      const useDerafsh = state.mode === 'advanced' && player.tokenId === 'derafsh' && player.powerReady;
      const useBazuband = state.mode === 'advanced' && player.tokenId === 'bazuband' && player.powerReady;
      const cost = Math.max(0, tile.price - (useDerafsh ? 20 : 0));
      if (player.money < cost) return false;

      player.money -= cost;
      prop.ownerId = player.id;
      if (useDerafsh) {
        player.powerReady = false;
        addLog(state, `🚩 ${player.name} با درفشِ کاویانی مرزبانی «${tile.name}» را با ۲۰ زر تخفیف (${cost} زر) گرفت!`, 'good');
      } else if (useBazuband) {
        player.powerReady = false;
        player.money += 25;
        addLog(state, `💎 ${player.name} مرزبانی «${tile.name}» را گرفت و با «پیمانِ سمنگان» ۲۵ زر پاداش پیوند دریافت کرد!`, 'good');
      } else {
        addLog(state, `🏰 ${player.name} مرزبانی «${tile.name}» را به قیمت ${cost} زر بر عهده گرفت.`, 'good');
      }
      state.phase = 'post_action';
      checkDuelEligibility(state);
      return true;
    }

    case 'DECLINE_TO_AUCTION': {
      if (state.phase !== 'landed_unowned') return false;
      const tileId = player.position;
      state.auction = {
        tileId,
        highestBid: 0,
        highestBidderId: null,
        eligibleIds: getActivePlayers(state).map((p) => p.id),
        passedIds: [],
        turnCursor: 0
      };
      state.phase = 'auction';
      addLog(state, `🔨 مزایدهٔ عمومی برای «${TILES[tileId].name}» آغاز شد (شروع از ۱۰ زر).`, 'system');
      return true;
    }

    case 'PLACE_BID': {
      if (state.phase !== 'auction' || !state.auction) return false;
      const auc = state.auction;
      const bidder = state.players.find((p) => p.id === intent.playerId);
      if (!bidder || bidder.bankrupt || auc.passedIds.includes(intent.playerId)) return false;
      const minReq = auc.highestBid === 0 ? 10 : auc.highestBid + 10;
      const discount = state.mode === 'advanced' && bidder.tokenId === 'derafsh' && bidder.powerReady ? 20 : 0;
      if (intent.amount < minReq || bidder.money + discount < intent.amount) return false;

      auc.highestBid = intent.amount;
      auc.highestBidderId = intent.playerId;
      addLog(state, `📣 ${bidder.name} پیشنهاد ${intent.amount} زر داد.`, 'info');
      advanceAuctionCursor(state);
      return true;
    }

    case 'PASS_BID': {
      if (state.phase !== 'auction' || !state.auction) return false;
      const auc = state.auction;
      if (!auc.passedIds.includes(intent.playerId)) auc.passedIds.push(intent.playerId);
      const remaining = auc.eligibleIds.filter((id) => !auc.passedIds.includes(id));
      if (remaining.length === 0 || (remaining.length === 1 && auc.highestBidderId === remaining[0])) {
        finalizeAuction(state);
        return true;
      }
      advanceAuctionCursor(state);
      return true;
    }

    case 'RESOLVE_RENT': {
      if (state.phase !== 'rent_decision' || !state.pendingRent) return false;
      const pr = state.pendingRent;
      const owner = state.players.find((p) => p.id === pr.ownerId)!;
      const tile = TILES[pr.tileId];
      state.pendingRent = null;

      if (intent.choice === 'gorz' && pr.canUseGorz) {
        player.powerReady = false;
        const discounted = Math.ceil(pr.amount / 2);
        addLog(state, `🔨 ${player.name} با «گُرزِ گاوسار» راهداری «${tile.name}» را نصف کرد (${discounted} زر)!`, 'epic');
        if (applyPayment(state, player, discounted, owner.id, `راهداری با تخفیف گرز (${tile.name})`)) {
          state.phase = 'post_action';
          checkDuelEligibility(state);
        }
        return true;
      }

      if (intent.choice === 'duel_rent' && pr.ownerOnTile) {
        beginActiveDuel(state, player.id, owner.id, pr.tileId, 'rent_waiver', pr.amount, rng);
        return true;
      }

      addLog(state, `💰 ${player.name} مبلغ ${pr.amount} زر راهداری «${tile.name}» به ${owner.name} پرداخت کرد.`, 'warn');
      if (applyPayment(state, player, pr.amount, owner.id, `راهداری ${tile.name}`)) {
        state.phase = 'post_action';
        checkDuelEligibility(state);
      }
      return true;
    }

    case 'OFFER_DUEL_DECISION': {
      if (state.phase !== 'duel_offer' || !state.pendingDuel) return false;
      const duel = state.pendingDuel;
      state.pendingDuel = null;
      if (!intent.accept) {
        state.phase = 'post_action';
        return true;
      }
      const targetId = intent.opponentId || duel.opponentIds[0];
      const opp = state.players.find((p) => p.id === targetId);
      if (!opp || opp.bankrupt) {
        state.phase = 'post_action';
        return false;
      }
      beginActiveDuel(state, duel.challengerId, targetId, duel.tileId, duel.stakeType, duel.rentAmount, rng);
      return true;
    }

    case 'DUEL_FARRAH_REROLL': {
      if (state.phase !== 'duel_resolve' || !state.activeDuel) return false;
      const d = state.activeDuel;
      const target = state.players.find((p) => p.id === intent.playerId);
      if (!target || !target.farrahRerollReady) return false;

      if (intent.playerId === d.challengerId && !d.challengerRerolled) {
        target.farrahRerollReady = false;
        d.challengerRerolled = true;
        d.challengerRoll = rollDie(rng);
        addLog(state, `✨ ${target.name} توکنِ فَرّه را در رَزم خرج کرد! تاس جدید: ${d.challengerRoll}`, 'epic');
        return true;
      }
      if (intent.playerId === d.opponentId && !d.opponentRerolled) {
        target.farrahRerollReady = false;
        d.opponentRerolled = true;
        d.opponentRoll = rollDie(rng);
        addLog(state, `✨ ${target.name} توکنِ فَرّه را در رَزم خرج کرد! تاس جدید: ${d.opponentRoll}`, 'epic');
        return true;
      }
      return false;
    }

    case 'FINALIZE_DUEL': {
      if (state.phase !== 'duel_resolve' || !state.activeDuel) return false;
      const d = state.activeDuel;
      state.activeDuel = null;
      const challenger = state.players.find((p) => p.id === d.challengerId)!;
      const opponent = state.players.find((p) => p.id === d.opponentId)!;
      const tile = TILES[d.tileId];

      if (d.challengerRoll > d.opponentRoll) {
        if (d.stakeType === 'rent_waiver') {
          addLog(state, `🏆 ${challenger.name} پیروز رَزم شد و از پرداخت ${d.rentAmount} زر راهداری معاف گشت!`, 'good');
        } else {
          const prize = Math.min(50, opponent.money);
          opponent.money -= prize;
          challenger.money += prize;
          addLog(state, `🏆 ${challenger.name} پیروز رَزم شد و ${prize} زر از ${opponent.name} گرفت!`, 'good');
        }
        advanceHaftKhan(state, challenger, `پیروزی در رَزمِ پهلوانی برابر ${opponent.name}`);
        if (!isGameOver(state)) state.phase = 'post_action';
      } else if (d.opponentRoll > d.challengerRoll) {
        if (d.stakeType === 'rent_waiver') {
          const penaltyTotal = d.rentAmount + 25;
          addLog(
            state,
            `🛡️ ${opponent.name} پیروز رَزم شد! ${challenger.name} باید ${d.rentAmount} زر راهداری + ۲۵ زر تاوان بپردازد.`,
            'warn'
          );
          advanceHaftKhan(state, opponent, `دفاع پیروزمندانه در رَزم برابر ${challenger.name}`);
          if (!isGameOver(state)) {
            if (applyPayment(state, challenger, penaltyTotal, opponent.id, `راهداری و تاوان رَزم (${tile.name})`)) {
              state.phase = 'post_action';
            }
          }
        } else {
          addLog(state, `🛡️ ${opponent.name} پیروز رَزم شد و ۵۰ زر می‌گیرد!`, 'warn');
          advanceHaftKhan(state, opponent, `پیروزی در رَزمِ پهلوانی برابر ${challenger.name}`);
          if (!isGameOver(state)) {
            if (applyPayment(state, challenger, 50, opponent.id, 'باخت در رَزمِ پهلوانی')) {
              state.phase = 'post_action';
            }
          }
        }
      } else {
        if (d.stakeType === 'rent_waiver') {
          addLog(state, `⚖️ رَزم مساوی شد؛ راهداری عادی (${d.rentAmount} زر) پرداخت می‌شود.`, 'info');
          if (applyPayment(state, challenger, d.rentAmount, opponent.id, `راهداری ${tile.name}`)) {
            state.phase = 'post_action';
          }
        } else {
          addLog(state, `⚖️ رَزمِ پهلوانی مساوی شد و صلح برقرار ماند.`, 'info');
          state.phase = 'post_action';
        }
      }
      return true;
    }

    case 'SIMURGH_SWAP_CARD': {
      if (state.phase !== 'card_drawn' || !state.pendingCard?.canSwap) return false;
      player.powerReady = false;
      state.decks.chance.push(state.pendingCard.card);
      const nextCard = state.decks.chance.shift()!;
      state.pendingCard = { card: nextCard, deckType: 'chance', canSwap: false };
      addLog(state, `🪶 ${player.name} با «پَرِ سیمرغ» کارت خود را تعویض کرد: ${nextCard.title}`, 'epic');
      return true;
    }

    case 'RESOLVE_CARD': {
      if (state.phase !== 'card_drawn' || !state.pendingCard) return false;
      const { card, deckType } = state.pendingCard;
      state.pendingCard = null;
      if (card.action !== 'keep_jail_free') state.decks[deckType].push(card);

      switch (card.action) {
        case 'gain':
          player.money += card.amount || 0;
          addLog(state, `💰 ${player.name} مبلغ ${card.amount} زر از خزانه دریافت کرد.`, 'good');
          state.phase = 'post_action';
          checkDuelEligibility(state);
          return true;
        case 'pay':
          if (state.mode === 'advanced' && player.tokenId === 'siavash' && player.powerReady) {
            player.powerReady = false;
            addLog(state, `🔥 ${player.name} با «گذر از آتش» سیاوش از جریمهٔ «${card.title}» (${card.amount || 0} زر) بی‌گزند عبور کرد!`, 'good');
            state.phase = 'post_action';
            checkDuelEligibility(state);
            return true;
          }
          if (applyPayment(state, player, card.amount || 0, null, card.title)) {
            state.phase = 'post_action';
            checkDuelEligibility(state);
          }
          return true;
        case 'keep_jail_free':
          player.jailFreeCards.push(deckType);
          addLog(state, `🪶 ${player.name} کارت آزادی از چاهِ بیژن را نگه داشت.`, 'good');
          state.phase = 'post_action';
          checkDuelEligibility(state);
          return true;
        case 'go_to_jail':
          sendToJail(state, player, card.title);
          return true;
        case 'move_to':
          movePlayerTo(state, player, card.target ?? 0, rng, card.collectGo !== false);
          return true;
        case 'move_back': {
          const dest = (player.position - (card.steps || 3) + 40) % 40;
          player.position = dest;
          resolveLanding(state, player, dest, rng);
          return true;
        }
        case 'nearest_railroad': {
          const nextRR = RAILROAD_TILES.find((id) => id > player.position) ?? RAILROAD_TILES[0];
          if (nextRR < player.position) grantGoSalary(state, player);
          player.position = nextRR;
          if (!checkVictory(state)) resolveLanding(state, player, nextRR, rng, { railroadMult: card.rentMult || 2 });
          return true;
        }
        case 'nearest_utility': {
          const nextUtil = UTILITY_TILES.find((id) => id > player.position) ?? UTILITY_TILES[0];
          if (nextUtil < player.position) grantGoSalary(state, player);
          player.position = nextUtil;
          if (!checkVictory(state)) {
            const extraRoll = rollDie(rng) + rollDie(rng);
            resolveLanding(state, player, nextUtil, rng, { utilityRoll: extraRoll, utilityDiceMult: card.diceMult || 10 });
          }
          return true;
        }
        case 'repairs': {
          let total = 0;
          for (const prop of Object.values(state.properties)) {
            if (prop.ownerId === player.id) {
              total += prop.level === 5 ? card.perHotel || 100 : prop.level * (card.perHouse || 25);
            }
          }
          if (total === 0 || applyPayment(state, player, total, null, card.title)) {
            state.phase = 'post_action';
            checkDuelEligibility(state);
          }
          return true;
        }
        case 'pay_each_player': {
          const others = getActivePlayers(state).filter((p) => p.id !== player.id);
          const total = others.length * (card.amount || 50);
          if (player.money >= total) {
            player.money -= total;
            for (const other of others) other.money += card.amount || 50;
            state.phase = 'post_action';
            checkDuelEligibility(state);
          } else {
            applyPayment(state, player, total, null, card.title);
          }
          return true;
        }
        case 'collect_from_players': {
          const others = getActivePlayers(state).filter((p) => p.id !== player.id);
          let collected = 0;
          for (const other of others) {
            const paid = Math.min(other.money, card.amount || 50);
            other.money -= paid;
            collected += paid;
          }
          player.money += collected;
          state.phase = 'post_action';
          checkDuelEligibility(state);
          return true;
        }
        default:
          state.phase = 'post_action';
          return true;
      }
    }

    case 'PEEK_CARDS': {
      if (state.phase !== 'pre_roll' || state.mode !== 'advanced' || player.tokenId !== 'jam' || !player.powerReady) {
        return false;
      }
      player.powerReady = false;
      state.peekModal = { deckType: intent.deckType, cards: state.decks[intent.deckType].slice(0, 3) };
      addLog(state, `🏆 ${player.name} با «جامِ جَم» ۳ کارت بالای دسته را دید.`, 'epic');
      return true;
    }

    case 'REORDER_PEEKED': {
      if (!state.peekModal || state.peekModal.deckType !== intent.deckType) return false;
      const topThree = state.decks[intent.deckType].slice(0, 3);
      const reordered = intent.orderedIds.map((id) => topThree.find((c) => c.id === id)).filter(Boolean);
      if (reordered.length !== topThree.length) return false;
      state.decks[intent.deckType].splice(0, 3, ...(reordered as typeof topThree));
      state.peekModal = null;
      return true;
    }

    case 'FLY_ARASH': {
      if (
        state.phase !== 'pre_roll' ||
        state.mode !== 'advanced' ||
        player.tokenId !== 'arash' ||
        !player.powerReady ||
        player.inJail
      ) {
        return false;
      }
      if (
        !(RAILROAD_TILES as readonly number[]).includes(player.position) ||
        !(RAILROAD_TILES as readonly number[]).includes(intent.targetRailroadId) ||
        player.position === intent.targetRailroadId
      ) {
        return false;
      }
      player.powerReady = false;
      addLog(
        state,
        `🏹 ${player.name} با «کمانِ آرش» به «${TILES[intent.targetRailroadId].name}» پرواز کرد!`,
        'epic'
      );
      movePlayerTo(state, player, intent.targetRailroadId, rng, true);
      return true;
    }

    case 'LEAVE_JAIL': {
      if (state.phase !== 'pre_roll' || !player.inJail) return false;
      if (intent.method === 'simurgh' && state.mode === 'advanced' && player.tokenId === 'simurgh' && player.powerReady) {
        player.powerReady = false;
        player.inJail = false;
        player.jailTurns = 0;
        addLog(state, `🪶 ${player.name} با «پَرِ سیمرغ» بی‌هزینه از چاهِ بیژن آزاد شد!`, 'epic');
        return true;
      }
      if (intent.method === 'card' && player.jailFreeCards.length > 0) {
        const dt = player.jailFreeCards.pop()!;
        const tmpl = dt === 'chance' ? CHANCE_CARDS.find((c) => c.id === 'c9') : CHEST_CARDS.find((c) => c.id === 'g5');
        if (tmpl) state.decks[dt].push(cloneCard(tmpl, dt));
        player.inJail = false;
        player.jailTurns = 0;
        addLog(state, `🗝️ ${player.name} با کارت آزادی از چاهِ بیژن رها شد.`, 'good');
        return true;
      }
      if (intent.method === 'pay' && player.money >= 50) {
        player.money -= 50;
        player.inJail = false;
        player.jailTurns = 0;
        addLog(state, `💰 ${player.name} ۵۰ زر پرداخت و از چاهِ بیژن آزاد شد.`, 'info');
        return true;
      }
      return false;
    }

    case 'BUILD': {
      if (state.phase !== 'pre_roll' && state.phase !== 'post_action') return false;
      const check = canBuildOnTile(state, player.id, intent.tileId);
      if (!check.ok) return false;
      const tile = TILES[intent.tileId];
      const prop = state.properties[intent.tileId];
      player.money -= check.cost;
      if (check.kavehDiscount > 0) player.powerReady = false;

      if (prop.level < 4) {
        prop.level += 1;
        state.bankSupply.caravanserais -= 1;
        addLog(state, `🏕️ ${player.name} در «${tile.name}» کاروانسرای شماره ${prop.level} را ساخت.`, 'good');
      } else {
        prop.level = 5;
        state.bankSupply.caravanserais += 4;
        state.bankSupply.fortresses -= 1;
        addLog(state, `🏯 ${player.name} در «${tile.name}» دژِ شاهی برافراشت!`, 'epic');
        if (state.mode === 'advanced' && !prop.fortAwarded) {
          prop.fortAwarded = true;
          player.farrahBadges += 1;
          addLog(state, `🌟 ساخت دژِ شاهی +۱ نشان فَرّهٔ ایزدی به ${player.name} داد (${player.farrahBadges}/۳)!`, 'victory');
          if (!player.firstFortressBuilt) {
            player.firstFortressBuilt = true;
            advanceHaftKhan(state, player, 'ساخت نخستین دژِ شاهی');
          }
          checkVictory(state);
        }
      }
      return true;
    }

    case 'SELL_BUILDING': {
      const tile = TILES[intent.tileId];
      const prop = state.properties[intent.tileId];
      if (!tile || tile.type !== 'property' || !tile.group || !tile.buildCost || prop.ownerId !== player.id || prop.level <= 0) {
        return false;
      }
      const maxLevel = Math.max(...getGroupTiles(tile.group).map((t) => state.properties[t.id].level));
      if (prop.level < maxLevel) return false;
      if (prop.level === 5) {
        if (state.bankSupply.caravanserais < 4) return false;
        prop.level = 4;
        state.bankSupply.fortresses += 1;
        state.bankSupply.caravanserais -= 4;
      } else {
        prop.level -= 1;
        state.bankSupply.caravanserais += 1;
      }
      player.money += Math.floor(tile.buildCost / 2);
      return true;
    }

    case 'TOGGLE_MORTGAGE': {
      const tile = TILES[intent.tileId];
      const prop = state.properties[intent.tileId];
      if (!prop || prop.ownerId !== player.id || !tile.mortgage) return false;
      if (!prop.mortgaged) {
        if (tile.group && tile.type === 'property' && getGroupTiles(tile.group).some((t) => state.properties[t.id].level > 0)) {
          return false;
        }
        prop.mortgaged = true;
        player.money += tile.mortgage;
        addLog(state, `📜 ${player.name} «${tile.name}» را به ارزش ${tile.mortgage} زر رهن داد.`, 'warn');
        return true;
      }
      const payoff = state.mode === 'advanced' && player.tokenId === 'bazuband' ? tile.mortgage : Math.ceil(tile.mortgage * 1.1);
      if (player.money < payoff) return false;
      player.money -= payoff;
      prop.mortgaged = false;
      addLog(state, `📜 ${player.name} «${tile.name}» را با ${payoff} زر از رهن خارج کرد.`, 'good');
      return true;
    }

    case 'FORM_PACT': {
      if (state.mode !== 'advanced' || player.id === intent.partnerId || hasActivePact(state, player.id, intent.partnerId)) {
        return false;
      }
      const partner = state.players.find((p) => p.id === intent.partnerId);
      if (!partner || partner.bankrupt) return false;
      state.pacts.push({ p1: player.id, p2: partner.id, roundsRemaining: 3 });
      if (player.tokenId === 'bazuband' && player.powerReady) {
        player.powerReady = false;
        player.money += 25;
        addLog(state, `💎 ${player.name} با «پیمانِ سمنگان» ۲۵ زر پاداش پیوند دریافت کرد!`, 'good');
      }
      addLog(state, `🤝 «درفشِ صلح و پیمان» برای ۳ دور میان ${player.name} و ${partner.name} بسته شد.`, 'good');
      return true;
    }

    case 'BREAK_PACT': {
      const idx = state.pacts.findIndex(
        (p) =>
          p.roundsRemaining > 0 &&
          ((p.p1 === player.id && p.p2 === intent.partnerId) || (p.p1 === intent.partnerId && p.p2 === player.id))
      );
      if (idx === -1) return false;
      state.pacts.splice(idx, 1);
      addLog(state, `💔 ${player.name} درفشِ صلح را شکست و ۱۰۰ زر تاوان می‌دهد!`, 'danger');
      applyPayment(state, player, 100, null, 'جریمهٔ پیمان‌شکنی');
      return true;
    }

    case 'TRADE': {
      const partner = state.players.find((p) => p.id === intent.toId);
      if (!partner || partner.bankrupt || partner.id === player.id) return false;
      if (intent.offerMoney < 0 || intent.requestMoney < 0 || player.money < intent.offerMoney || partner.money < intent.requestMoney) {
        return false;
      }
      for (const id of intent.offerTileIds) {
        if (state.properties[id]?.ownerId !== player.id || state.properties[id]?.level > 0) return false;
      }
      for (const id of intent.requestTileIds) {
        if (state.properties[id]?.ownerId !== partner.id || state.properties[id]?.level > 0) return false;
      }
      player.money = player.money - intent.offerMoney + intent.requestMoney;
      partner.money = partner.money - intent.requestMoney + intent.offerMoney;
      for (const id of intent.offerTileIds) state.properties[id].ownerId = partner.id;
      for (const id of intent.requestTileIds) state.properties[id].ownerId = player.id;
      addLog(state, `⚖️ مبادلهٔ سرزمین و زر بین ${player.name} و ${partner.name} انجام شد.`, 'good');
      return true;
    }

    case 'SETTLE_DEBT': {
      if (state.phase !== 'debt' || !state.pendingDebt) return false;
      const debt = state.pendingDebt;
      const debtor = state.players.find((p) => p.id === debt.debtorId)!;
      if (debtor.money < debt.amount) return false;
      debtor.money -= debt.amount;
      if (debt.creditorId) {
        const cred = state.players.find((p) => p.id === debt.creditorId);
        if (cred && !cred.bankrupt) cred.money += debt.amount;
      }
      addLog(state, `✅ بدهی ${debt.amount} زری ${debtor.name} تسویه شد.`, 'good');
      state.pendingDebt = null;
      state.phase = 'post_action';
      checkDuelEligibility(state);
      return true;
    }

    case 'DECLARE_BANKRUPTCY': {
      if (state.phase !== 'debt' || !state.pendingDebt) return false;
      const debt = state.pendingDebt;
      const debtor = state.players.find((p) => p.id === debt.debtorId)!;
      const creditor = debt.creditorId ? state.players.find((p) => p.id === debt.creditorId) : null;

      for (const [idStr, prop] of Object.entries(state.properties)) {
        if (prop.ownerId === debtor.id && prop.level > 0) {
          const tile = TILES[Number(idStr)];
          if (prop.level === 5) state.bankSupply.fortresses += 1;
          else state.bankSupply.caravanserais += prop.level;
          debtor.money += Math.floor((prop.level * (tile.buildCost || 0)) / 2);
          prop.level = 0;
        }
      }

      if (creditor && !creditor.bankrupt) {
        creditor.money += Math.max(0, debtor.money);
        for (const prop of Object.values(state.properties)) {
          if (prop.ownerId === debtor.id) prop.ownerId = creditor.id;
        }
        creditor.jailFreeCards.push(...debtor.jailFreeCards);
      } else {
        for (const prop of Object.values(state.properties)) {
          if (prop.ownerId === debtor.id) {
            prop.ownerId = null;
            prop.mortgaged = false;
            prop.level = 0;
          }
        }
      }
      debtor.jailFreeCards = [];
      debtor.money = 0;
      debtor.bankrupt = true;
      state.pendingDebt = null;
      state.rolledDoublesThisTurn = false;
      addLog(state, `💀 ${debtor.name} ورشکسته شد.`, 'danger');

      if (state.cycleAnchorId === debtor.id) {
        const nextActive = getActivePlayers(state)[0];
        if (nextActive) state.cycleAnchorId = nextActive.id;
      }
      if (!checkVictory(state)) advanceTurn(state);
      return true;
    }

    case 'END_TURN': {
      if (state.phase !== 'post_action') return false;
      if (state.rolledDoublesThisTurn && !player.inJail) {
        state.rolledDoublesThisTurn = false;
        state.phase = 'pre_roll';
        addLog(state, `🎲 به پاس تاس جفت، ${player.name} یک بار دیگر تاس می‌اندازد!`, 'info');
        return true;
      }
      advanceTurn(state);
      return true;
    }
  }
}
