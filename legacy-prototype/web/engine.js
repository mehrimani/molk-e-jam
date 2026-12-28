(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./data.js'));
  } else {
    root.MolkEngine = factory(root.MolkData);
  }
})(typeof self !== 'undefined' ? self : this, function (Data) {
  'use strict';

  const { COLOR_GROUPS, TILES, TOKENS, CHANCE_CARDS, CHEST_CARDS } = Data;

  const SANCTUARY_TILES = new Set([0, 10, 20]);
  const RAILROAD_TILES = [5, 15, 25, 35];
  const UTILITY_TILES = [12, 28];
  const MAX_CYCLES = 12;
  const TARGET_FARRAH_BADGES = 3;

  function shuffle(array, rng) {
    const copy = array.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function cloneCard(card, deckType) {
    return Object.assign({}, card, { deckType });
  }

  function getGroupTiles(group) {
    return TILES.filter((t) => t.group === group);
  }

  function hasMonopoly(state, playerId, group) {
    if (!group || group === 'railroad' || group === 'utility') return false;
    const groupTiles = getGroupTiles(group);
    return groupTiles.every((t) => state.properties[t.id].ownerId === playerId);
  }

  function hasAnyMortgagedInGroup(state, group) {
    return getGroupTiles(group).some((t) => state.properties[t.id].mortgaged);
  }

  function countOwnedByGroup(state, playerId, group) {
    return getGroupTiles(group).filter(
      (t) => state.properties[t.id].ownerId === playerId && !state.properties[t.id].mortgaged
    ).length;
  }

  function hasActivePact(state, p1Id, p2Id) {
    return state.pacts.some(
      (p) =>
        p.roundsRemaining > 0 &&
        ((p.p1 === p1Id && p.p2 === p2Id) || (p.p1 === p2Id && p.p2 === p1Id))
    );
  }

  function getToken(tokenId) {
    return TOKENS.find((t) => t.id === tokenId) || TOKENS[0];
  }

  function getActivePlayers(state) {
    return state.players.filter((p) => !p.bankrupt);
  }

  function currentPlayer(state) {
    return state.players[state.currentPlayerIndex];
  }

  function addLog(state, text, type = 'info') {
    state.logs.unshift({
      id: ++state.logCounter,
      cycle: state.cycle,
      text,
      type
    });
    if (state.logs.length > 120) {
      state.logs.length = 120;
    }
  }

  function createGame({ players, mode = 'advanced', rng = Math.random }) {
    if (!players || players.length < 2 || players.length > 6) {
      throw new Error('تعداد بازیکنان باید بین ۲ تا ۶ نفر باشد.');
    }

    const properties = {};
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

    const initializedPlayers = players.map((p, idx) => ({
      id: p.id || `p${idx + 1}`,
      name: p.name || `پهلوان ${idx + 1}`,
      tokenId: p.tokenId || TOKENS[idx].id,
      isAI: Boolean(p.isAI),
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

    const state = {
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
      pendingDebt: null,
      auction: null,
      peekModal: null,
      winner: null,
      logs: [],
      logCounter: 0
    };

    state._rng = rng;
    addLog(
      state,
      `بازی «مُلکِ جَم» در حالت ${mode === 'advanced' ? 'پیشرفته (هفت‌خوان و فَرّه)' : 'کلاسیک'} با ${initializedPlayers.length} پهلوان آغاز شد.`,
      'system'
    );
    return state;
  }

  function rollDie(state) {
    const rng = state._rng || Math.random;
    return Math.floor(rng() * 6) + 1;
  }

  function calculateRent(state, tileId, diceSum, options = {}) {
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
      if (options.utilityDiceMult) {
        return diceSum * options.utilityDiceMult;
      }
      const count = countOwnedByGroup(state, prop.ownerId, 'utility');
      return diceSum * (count >= 2 ? 10 : 4);
    }

    if (tile.type === 'property') {
      if (prop.level > 0) {
        return tile.rents[prop.level];
      }
      const monopoly = hasMonopoly(state, prop.ownerId, tile.group) && !hasAnyMortgagedInGroup(state, tile.group);
      return tile.rents[0] * (monopoly ? 2 : 1);
    }

    return 0;
  }

  function calculatePlayerNetWorth(state, player) {
    if (player.bankrupt) return 0;
    let total = player.money;
    for (const [idStr, prop] of Object.entries(state.properties)) {
      if (prop.ownerId === player.id) {
        const tile = TILES[Number(idStr)];
        total += prop.mortgaged ? tile.mortgage : tile.price;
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

  function checkVictory(state) {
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
          reason: `پایان ${MAX_CYCLES} چرخهٔ سپهر کیانی (بیشترین ثروت و فرّه)`,
          standings
        };
        addLog(state, `👑 با پایان چرخهٔ دوازدهم سپهر کیانی، ${standings[0].name} پیروز بازی شد!`, 'victory');
        return true;
      }
    }
    return false;
  }

  function buildStandings(state) {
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

  function grantGoSalary(state, player) {
    const bonus = state.mode === 'advanced' && player.tokenId === 'taj' ? 240 : 200;
    player.money += bonus;
    player.lapCount += 1;
    player.mazandaranBonusThisLap = false;
    if (state.mode === 'advanced') {
      player.farrahRerollReady = true;
      player.powerReady = true;
    }
    addLog(state, `🌸 ${player.name} از درگاه نوروز گذشت و ${bonus} زر دریافت کرد (قابلیت‌ها شارژ شد).`, 'good');

    if (player.id === state.cycleAnchorId) {
      state.cycle += 1;
      addLog(state, `🌀 چرخهٔ سپهر کیانی به دور ${Math.min(state.cycle, MAX_CYCLES)} رسید.`, 'system');
    }
  }

  function advanceHaftKhan(state, player, reasonText) {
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
        addLog(state, `💰 پاداش جایگزین خوان هفتم: ۵۰ زر از خزانه دریافت شد.`, 'good');
      }
      checkVictory(state);
    }
  }

  function findEligibleFreeCaravanseraiTile(state, playerId) {
    for (const tile of TILES) {
      if (tile.type !== 'property') continue;
      if (!hasMonopoly(state, playerId, tile.group) || hasAnyMortgagedInGroup(state, tile.group)) continue;
      const prop = state.properties[tile.id];
      if (prop.level >= 4) continue;
      const groupLevels = getGroupTiles(tile.group).map((t) => state.properties[t.id].level);
      const minLevel = Math.min(...groupLevels);
      if (prop.level === minLevel) return tile;
    }
    return null;
  }

  function sendToJail(state, player, reasonText) {
    player.position = 10;
    player.inJail = true;
    player.jailTurns = 0;
    state.doublesStreak = 0;
    state.rolledDoublesThisTurn = false;
    addLog(state, `⛓️ ${player.name} به چاه بیژن افتاد (${reasonText}).`, 'warn');
    if (state.phase !== 'game_over') {
      state.phase = 'post_action';
    }
  }

  function applyPayment(state, payer, amount, creditorId = null, reason = '') {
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

  function settleDebt(state) {
    if (state.phase !== 'debt' || !state.pendingDebt) return false;
    const debt = state.pendingDebt;
    const debtor = state.players.find((p) => p.id === debt.debtorId);
    if (debtor.money < debt.amount) return false;

    debtor.money -= debt.amount;
    if (debt.creditorId) {
      const creditor = state.players.find((p) => p.id === debt.creditorId);
      if (creditor && !creditor.bankrupt) creditor.money += debt.amount;
    }
    addLog(state, `✅ بدهی ${debt.amount} زری ${debtor.name} (${debt.reason}) تسویه شد.`, 'good');
    state.pendingDebt = null;
    state.phase = 'post_action';
    checkDuelEligibility(state);
    return true;
  }

  function declareBankruptcy(state) {
    if (state.phase !== 'debt' || !state.pendingDebt) return false;
    const debt = state.pendingDebt;
    const debtor = state.players.find((p) => p.id === debt.debtorId);
    const creditor = debt.creditorId ? state.players.find((p) => p.id === debt.creditorId) : null;

    // Sell any remaining buildings back to bank at half cost first
    for (const [idStr, prop] of Object.entries(state.properties)) {
      if (prop.ownerId === debtor.id && prop.level > 0) {
        const tile = TILES[Number(idStr)];
        if (prop.level === 5) {
          state.bankSupply.fortresses += 1;
        } else {
          state.bankSupply.caravanserais += prop.level;
        }
        debtor.money += Math.floor((prop.level * tile.buildCost) / 2);
        prop.level = 0;
      }
    }

    if (creditor && !creditor.bankrupt) {
      creditor.money += Math.max(0, debtor.money);
      for (const prop of Object.values(state.properties)) {
        if (prop.ownerId === debtor.id) prop.ownerId = creditor.id;
      }
      creditor.jailFreeCards.push(...debtor.jailFreeCards);
      debtor.jailFreeCards = [];
      addLog(state, `💀 ${debtor.name} ورشکست شد و تمام دارایی‌هایش به ${creditor.name} منتقل گشت.`, 'danger');
    } else {
      for (const prop of Object.values(state.properties)) {
        if (prop.ownerId === debtor.id) {
          prop.ownerId = null;
          prop.mortgaged = false;
          prop.level = 0;
        }
      }
      for (const deckType of debtor.jailFreeCards) {
        const template = deckType === 'chance' ? CHANCE_CARDS.find((c) => c.id === 'c9') : CHEST_CARDS.find((c) => c.id === 'g5');
        if (template) state.decks[deckType].push(cloneCard(template, deckType));
      }
      debtor.jailFreeCards = [];
      addLog(state, `💀 ${debtor.name} در برابر خزانه ورشکست شد و سرزمین‌هایش آزاد شدند.`, 'danger');
    }

    debtor.money = 0;
    debtor.bankrupt = true;
    state.pendingDebt = null;
    state.rolledDoublesThisTurn = false;

    if (state.cycleAnchorId === debtor.id) {
      const nextActive = getActivePlayers(state)[0];
      if (nextActive) state.cycleAnchorId = nextActive.id;
    }

    if (!checkVictory(state)) {
      advanceTurn(state, true);
    }
    return true;
  }

  function startRoll(state) {
    if (state.phase !== 'pre_roll') return { ok: false, error: 'در این مرحله امکان پرتاب تاس نیست.' };
    const player = currentPlayer(state);

    const d1 = rollDie(state);
    const d2 = rollDie(state);
    state.lastDice = [d1, d2];
    state.movementShift = 0;
    const isDoubles = d1 === d2;

    if (player.inJail) {
      addLog(state, `🎲 ${player.name} برای آزادی از چاه بیژن تاس ریخت: ${d1} و ${d2}`, 'info');
      if (isDoubles) {
        player.inJail = false;
        player.jailTurns = 0;
        state.rolledDoublesThisTurn = false;
        addLog(state, `🔓 جفت آمد! ${player.name} از چاه بیژن رهایی یافت و ${d1 + d2} خانه حرکت می‌کند.`, 'good');
        movePlayerSteps(state, player, d1 + d2);
        return { ok: true, dice: [d1, d2], escapedJail: true };
      }

      player.jailTurns += 1;
      if (player.jailTurns >= 3) {
        player.inJail = false;
        player.jailTurns = 0;
        addLog(state, `⛓️ نوبت سوم در چاه! ${player.name} ۵۰ زر می‌پردازد و حرکت می‌کند.`, 'warn');
        const paid = applyPayment(state, player, 50, null, 'جریمه خروج اجباری از چاه بیژن');
        if (paid) {
          movePlayerSteps(state, player, d1 + d2);
        }
        return { ok: true, dice: [d1, d2], forcedJailExit: true };
      }

      addLog(state, `🔒 جفت نیامد (${player.jailTurns}/۳). ${player.name} در چاه بیژن می‌ماند.`, 'info');
      state.phase = 'post_action';
      return { ok: true, dice: [d1, d2], stayedInJail: true };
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
      addLog(state, `⚡ سومین تاس جفت پیاپی! خشم بخت گریبان ${player.name} را گرفت.`, 'warn');
      sendToJail(state, player, 'سه جفت پیاپی');
      return { ok: true, dice: [d1, d2], tripleDoubles: true };
    }

    const canReroll = state.mode === 'advanced' && player.farrahRerollReady;
    const canRakhsh = state.mode === 'advanced' && player.tokenId === 'rakhsh' && player.powerReady;

    if (canReroll || canRakhsh) {
      state.phase = 'dice_decision';
      return { ok: true, dice: [d1, d2], awaitingDecision: true };
    }

    movePlayerSteps(state, player, d1 + d2);
    return { ok: true, dice: [d1, d2] };
  }

  function useFarrahReroll(state, dieIndex) {
    if (state.phase !== 'dice_decision') return false;
    const player = currentPlayer(state);
    if (!player.farrahRerollReady) return false;
    if (dieIndex !== 0 && dieIndex !== 1) return false;

    const newVal = rollDie(state);
    state.lastDice[dieIndex] = newVal;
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
      `✨ ${player.name} از توکن «فَرّه» استفاده کرد و تاس ${dieIndex + 1} را بازپرتاب نمود: [${state.lastDice[0]}, ${state.lastDice[1]}]`,
      'epic'
    );

    if (state.doublesStreak >= 3) {
      sendToJail(state, player, 'سه جفت پیاپی');
      return true;
    }
    return true;
  }

  function useRakhshShift(state, delta) {
    if (state.phase !== 'dice_decision') return false;
    const player = currentPlayer(state);
    if (player.tokenId !== 'rakhsh' || !player.powerReady) return false;
    if (delta !== 1 && delta !== -1) return false;

    player.powerReady = false;
    state.movementShift = delta;
    addLog(
      state,
      `🐎 ${player.name} قابلیت «تاختِ بی‌امان» رخش را فعال کرد (${delta > 0 ? '+۱' : '-۱'} خانه).`,
      'epic'
    );
    return true;
  }

  function confirmDiceMove(state) {
    if (state.phase !== 'dice_decision') return false;
    const player = currentPlayer(state);
    const total = Math.max(1, state.lastDice[0] + state.lastDice[1] + state.movementShift);
    state.movementShift = 0;
    movePlayerSteps(state, player, total);
    return true;
  }

  function movePlayerTo(state, player, targetId, { collectGo = true } = {}) {
    const oldPos = player.position;
    if (collectGo && targetId <= oldPos && targetId !== oldPos) {
      grantGoSalary(state, player);
    } else if (collectGo && targetId === 0) {
      grantGoSalary(state, player);
    }
    player.position = targetId;
    if (checkVictory(state)) return;
    resolveLanding(state, player, targetId);
  }

  function movePlayerSteps(state, player, steps) {
    state.lastMoveTotal = steps;
    const raw = player.position + steps;
    if (steps > 0 && raw >= 40) {
      grantGoSalary(state, player);
    }
    player.position = ((raw % 40) + 40) % 40;
    if (checkVictory(state)) return;
    resolveLanding(state, player, player.position);
  }

  function resolveLanding(state, player, tileId, specialRentOptions = {}) {
    const tile = TILES[tileId];
    state.pendingTileId = tileId;

    if (tile.isMazandaran && state.mode === 'advanced' && !player.mazandaranBonusThisLap) {
      player.mazandaranBonusThisLap = true;
      advanceHaftKhan(state, player, 'ورود به بیشهٔ مازندران');
      if (state.phase === 'game_over') return;
    }

    if (tile.type === 'go' || tile.type === 'jail' || tile.type === 'free') {
      if (tile.type === 'free') {
        addLog(state, `🛡️ ${player.name} در «خوانِ رستم» استراحت کرد.`, 'info');
      }
      state.phase = 'post_action';
      checkDuelEligibility(state);
      return;
    }

    if (tile.type === 'go_jail') {
      sendToJail(state, player, 'افتادن در کمینگاه شغاد');
      return;
    }

    if (tile.type === 'tax') {
      if (state.mode === 'advanced' && player.taxImmunity > 0) {
        player.taxImmunity -= 1;
        addLog(state, `📜 ${player.name} از کارت «مصونیت از مالیات» استفاده کرد و ${tile.amount} زر نپرداخت!`, 'good');
        state.phase = 'post_action';
        checkDuelEligibility(state);
        return;
      }
      addLog(state, `💸 ${player.name} در «${tile.name}» مبلغ ${tile.amount} زر خراج داد.`, 'warn');
      if (applyPayment(state, player, tile.amount, null, tile.name)) {
        state.phase = 'post_action';
        checkDuelEligibility(state);
      }
      return;
    }

    if (tile.type === 'chance' || tile.type === 'chest') {
      drawCard(state, tile.type);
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
        addLog(state, `🏡 ${player.name} در ملک خود «${tile.name}» فرود آمد.`, 'info');
        state.phase = 'post_action';
        checkDuelEligibility(state);
        return;
      }

      if (prop.mortgaged) {
        addLog(state, `📄 «${tile.name}» در رهن است؛ اجاره‌ای پرداخت نمی‌شود.`, 'info');
        state.phase = 'post_action';
        checkDuelEligibility(state);
        return;
      }

      if (hasActivePact(state, prop.ownerId, player.id)) {
        addLog(state, `🤝 به دلیل «درفش صلح و پیمان»، ${player.name} در «${tile.name}» اجاره نمی‌دهد!`, 'good');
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
      const owner = state.players.find((p) => p.id === prop.ownerId);

      // Check if Gorz power OR Duel-on-rent applies before charging!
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

  function resolveRentDecision(state, choice) {
    if (state.phase !== 'rent_decision' || !state.pendingRent) return false;
    const player = currentPlayer(state);
    const pr = state.pendingRent;
    const owner = state.players.find((p) => p.id === pr.ownerId);
    const tile = TILES[pr.tileId];

    if (choice === 'gorz' && pr.canUseGorz) {
      player.powerReady = false;
      const discounted = Math.ceil(pr.amount / 2);
      state.pendingRent = null;
      addLog(
        state,
        `🔨 ${player.name} «ضربهٔ پهلوانی» گرز گاوسار را به کار برد و به جای ${pr.amount} زر، ${discounted} زر پرداخت کرد!`,
        'epic'
      );
      if (applyPayment(state, player, discounted, owner.id, `راهداری با تخفیف گرز (${tile.name})`)) {
        state.phase = 'post_action';
        checkDuelEligibility(state);
      }
      return true;
    }

    if (choice === 'duel_rent' && pr.ownerOnTile) {
      state.pendingRent = null;
      const d1 = rollDie(state);
      const d2 = rollDie(state);
      addLog(state, `⚔️ دوئلِ معافیت از اجاره در «${tile.name}»: ${player.name} (${d1}) در برابر ${owner.name} (${d2})`, 'epic');
      if (d1 > d2) {
        addLog(state, `🏆 ${player.name} پیروز دوئل شد و از پرداخت ${pr.amount} زر اجاره معاف گشت!`, 'good');
        advanceHaftKhan(state, player, `پیروزی در دوئل برابر ${owner.name}`);
        if (state.phase !== 'game_over') state.phase = 'post_action';
      } else if (d2 > d1) {
        const penaltyTotal = pr.amount + 25;
        addLog(state, `🛡️ ${owner.name} پیروز شد! ${player.name} باید ${pr.amount} زر اجاره + ۲۵ زر تاوان شکست بپردازد.`, 'warn');
        advanceHaftKhan(state, owner, `دفاع در دوئل برابر ${player.name}`);
        if (state.phase !== 'game_over') {
          if (applyPayment(state, player, penaltyTotal, owner.id, `اجاره و تاوان دوئل ${tile.name}`)) {
            state.phase = 'post_action';
          }
        }
      } else {
        addLog(state, `⚖️ دوئل مساوی شد؛ اجارهٔ عادی (${pr.amount} زر) پرداخت می‌شود.`, 'info');
        if (applyPayment(state, player, pr.amount, owner.id, `راهداری ${tile.name}`)) {
          state.phase = 'post_action';
        }
      }
      return true;
    }

    // Standard full rent
    state.pendingRent = null;
    addLog(state, `💰 ${player.name} مبلغ ${pr.amount} زر راهداری «${tile.name}» به ${owner.name} پرداخت کرد.`, 'warn');
    if (applyPayment(state, player, pr.amount, owner.id, `راهداری ${tile.name}`)) {
      state.phase = 'post_action';
      checkDuelEligibility(state);
    }
    return true;
  }

  function checkDuelEligibility(state) {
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
        tileId: player.position
      };
      state.phase = 'duel_offer';
    }
  }

  function resolveDuelOffer(state, accept, opponentId = null) {
    if (state.phase !== 'duel_offer' || !state.pendingDuel) return false;
    const duel = state.pendingDuel;
    state.pendingDuel = null;

    if (!accept) {
      state.phase = 'post_action';
      return true;
    }

    const challenger = state.players.find((p) => p.id === duel.challengerId);
    const targetId = opponentId || duel.opponentIds[0];
    const opponent = state.players.find((p) => p.id === targetId);
    if (!opponent || opponent.bankrupt) {
      state.phase = 'post_action';
      return false;
    }

    let d1 = rollDie(state);
    let d2 = rollDie(state);
    if (d1 === d2) {
      d1 = rollDie(state);
      d2 = rollDie(state);
    }

    addLog(
      state,
      `⚔️ دوئل پهلوانی در «${TILES[duel.tileId].name}»: ${challenger.name} (${d1}) در برابر ${opponent.name} (${d2})`,
      'epic'
    );

    if (d1 > d2) {
      const prize = Math.min(50, opponent.money);
      opponent.money -= prize;
      challenger.money += prize;
      addLog(state, `🏆 ${challenger.name} پیروز دوئل شد و ${prize} زر از ${opponent.name} گرفت!`, 'good');
      advanceHaftKhan(state, challenger, `پیروزی در دوئل برابر ${opponent.name}`);
      if (state.phase !== 'game_over') state.phase = 'post_action';
    } else if (d2 > d1) {
      addLog(state, `🛡️ ${opponent.name} پیروز دوئل شد و ۵۰ زر می‌گیرد!`, 'warn');
      advanceHaftKhan(state, opponent, `پیروزی در دوئل برابر ${challenger.name}`);
      if (state.phase !== 'game_over') {
        if (applyPayment(state, challenger, 50, opponent.id, 'باخت در دوئل پهلوانی')) {
          state.phase = 'post_action';
        }
      }
    } else {
      addLog(state, `⚖️ دوئل پس از تکرار مساوی ماند و صلح برقرار شد.`, 'info');
      state.phase = 'post_action';
    }
    return true;
  }

  function buyCurrentProperty(state) {
    if (state.phase !== 'landed_unowned') return false;
    const player = currentPlayer(state);
    const tile = TILES[player.position];
    const prop = state.properties[tile.id];
    if (!tile || prop.ownerId) return false;

    const useDerafsh = state.mode === 'advanced' && player.tokenId === 'derafsh' && player.powerReady;
    const finalPrice = Math.max(0, tile.price - (useDerafsh ? 20 : 0));

    if (player.money < finalPrice) return false;
    player.money -= finalPrice;
    prop.ownerId = player.id;
    if (useDerafsh) {
      player.powerReady = false;
      addLog(
        state,
        `🚩 ${player.name} با «فراخوان ملت» درفش کاویانی، «${tile.name}» را با ۲۰ زر تخفیف (${finalPrice} زر) خرید!`,
        'good'
      );
    } else {
      addLog(state, `🏰 ${player.name} سرزمین «${tile.name}» را به قیمت ${finalPrice} زر خرید.`, 'good');
    }

    state.phase = 'post_action';
    checkDuelEligibility(state);
    return true;
  }

  function declineAndStartAuction(state) {
    if (state.phase !== 'landed_unowned') return false;
    const tileId = currentPlayer(state).position;
    const activeIds = getActivePlayers(state).map((p) => p.id);

    state.auction = {
      tileId,
      highestBid: 0,
      highestBidderId: null,
      eligibleIds: activeIds,
      passedIds: [],
      turnCursor: 0
    };
    state.phase = 'auction';
    addLog(state, `🔨 مزایدهٔ عمومی برای «${TILES[tileId].name}» آغاز شد (شروع از ۱۰ زر).`, 'system');
    return true;
  }

  function placeAuctionBid(state, playerId, amount) {
    if (state.phase !== 'auction' || !state.auction) return false;
    const auc = state.auction;
    const bidder = state.players.find((p) => p.id === playerId);
    if (!bidder || bidder.bankrupt || auc.passedIds.includes(playerId)) return false;

    const minRequired = auc.highestBid === 0 ? 10 : auc.highestBid + 10;
    if (amount < minRequired) return false;
    const discount = state.mode === 'advanced' && bidder.tokenId === 'derafsh' && bidder.powerReady ? 20 : 0;
    if (bidder.money + discount < amount) return false;

    auc.highestBid = amount;
    auc.highestBidderId = playerId;
    addLog(state, `📣 ${bidder.name} پیشنهاد ${amount} زر داد.`, 'info');
    advanceAuctionCursor(state);
    return true;
  }

  function passAuctionBid(state, playerId) {
    if (state.phase !== 'auction' || !state.auction) return false;
    const auc = state.auction;
    if (!auc.passedIds.includes(playerId)) {
      auc.passedIds.push(playerId);
    }
    const remaining = auc.eligibleIds.filter((id) => !auc.passedIds.includes(id));

    if (remaining.length === 0 || (remaining.length === 1 && auc.highestBidderId === remaining[0])) {
      finalizeAuction(state);
      return true;
    }

    advanceAuctionCursor(state);
    return true;
  }

  function advanceAuctionCursor(state) {
    const auc = state.auction;
    const remaining = auc.eligibleIds.filter((id) => !auc.passedIds.includes(id));
    if (remaining.length <= 1 && auc.highestBidderId) {
      finalizeAuction(state);
      return;
    }
    for (let step = 1; step <= auc.eligibleIds.length; step++) {
      const nextIdx = (auc.turnCursor + step) % auc.eligibleIds.length;
      const candId = auc.eligibleIds[nextIdx];
      if (!auc.passedIds.includes(candId)) {
        auc.turnCursor = nextIdx;
        return;
      }
    }
  }

  function finalizeAuction(state) {
    const auc = state.auction;
    const tile = TILES[auc.tileId];
    if (auc.highestBidderId) {
      const winner = state.players.find((p) => p.id === auc.highestBidderId);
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

  function drawCard(state, deckType) {
    const deck = state.decks[deckType];
    if (deck.length === 0) {
      const base = deckType === 'chance' ? CHANCE_CARDS : CHEST_CARDS;
      state.decks[deckType] = shuffle(
        base.map((c) => cloneCard(c, deckType)),
        state._rng || Math.random
      );
    }
    const card = state.decks[deckType].shift();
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

  function swapChanceCardWithSimurgh(state) {
    if (state.phase !== 'card_drawn' || !state.pendingCard || !state.pendingCard.canSwap) return false;
    const player = currentPlayer(state);
    player.powerReady = false;
    state.decks.chance.push(state.pendingCard.card);
    const nextCard = state.decks.chance.shift();
    state.pendingCard = { card: nextCard, deckType: 'chance', canSwap: false };
    addLog(state, `🪶 ${player.name} با «پَرِ سیمرغ» کارت خود را تعویض کرد: ${nextCard.title}`, 'epic');
    return true;
  }

  function resolveDrawnCard(state) {
    if (state.phase !== 'card_drawn' || !state.pendingCard) return false;
    const { card, deckType } = state.pendingCard;
    state.pendingCard = null;
    const player = currentPlayer(state);

    if (card.action !== 'keep_jail_free') {
      state.decks[deckType].push(card);
    }

    switch (card.action) {
      case 'gain': {
        player.money += card.amount;
        addLog(state, `💰 ${player.name} مبلغ ${card.amount} زر از خزانه دریافت کرد.`, 'good');
        state.phase = 'post_action';
        checkDuelEligibility(state);
        return true;
      }
      case 'pay': {
        if (applyPayment(state, player, card.amount, null, card.title)) {
          state.phase = 'post_action';
          checkDuelEligibility(state);
        }
        return true;
      }
      case 'keep_jail_free': {
        player.jailFreeCards.push(deckType);
        addLog(state, `🪶 ${player.name} کارت آزادی از چاه بیژن را نگه داشت.`, 'good');
        state.phase = 'post_action';
        checkDuelEligibility(state);
        return true;
      }
      case 'go_to_jail': {
        sendToJail(state, player, card.title);
        return true;
      }
      case 'move_to': {
        movePlayerTo(state, player, card.target, { collectGo: card.collectGo });
        return true;
      }
      case 'move_back': {
        const dest = (player.position - card.steps + 40) % 40;
        player.position = dest;
        resolveLanding(state, player, dest);
        return true;
      }
      case 'nearest_railroad': {
        const nextRR = RAILROAD_TILES.find((id) => id > player.position) ?? RAILROAD_TILES[0];
        if (nextRR < player.position) grantGoSalary(state, player);
        player.position = nextRR;
        if (checkVictory(state)) return true;
        resolveLanding(state, player, nextRR, { railroadMult: card.rentMult || 2 });
        return true;
      }
      case 'nearest_utility': {
        const nextUtil = UTILITY_TILES.find((id) => id > player.position) ?? UTILITY_TILES[0];
        if (nextUtil < player.position) grantGoSalary(state, player);
        player.position = nextUtil;
        if (checkVictory(state)) return true;
        const extraRoll = rollDie(state) + rollDie(state);
        addLog(state, `🎲 تاس منبع ایزدی: ${extraRoll}`, 'info');
        resolveLanding(state, player, nextUtil, { utilityRoll: extraRoll, utilityDiceMult: card.diceMult || 10 });
        return true;
      }
      case 'repairs': {
        let total = 0;
        for (const prop of Object.values(state.properties)) {
          if (prop.ownerId === player.id) {
            if (prop.level === 5) total += card.perHotel;
            else total += prop.level * card.perHouse;
          }
        }
        addLog(state, `🛠️ هزینهٔ مرمت ابنیهٔ ${player.name}: ${total} زر`, 'warn');
        if (total === 0 || applyPayment(state, player, total, null, card.title)) {
          state.phase = 'post_action';
          checkDuelEligibility(state);
        }
        return true;
      }
      case 'pay_each_player': {
        const others = getActivePlayers(state).filter((p) => p.id !== player.id);
        const total = others.length * card.amount;
        if (player.money >= total) {
          player.money -= total;
          for (const other of others) other.money += card.amount;
          addLog(state, `🎁 ${player.name} به هر رقیب ${card.amount} زر عیدی داد.`, 'warn');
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
          const paid = Math.min(other.money, card.amount);
          other.money -= paid;
          collected += paid;
        }
        player.money += collected;
        addLog(state, `🎉 ${player.name} در مجموع ${collected} زر از رقبا جمع‌آوری کرد.`, 'good');
        state.phase = 'post_action';
        checkDuelEligibility(state);
        return true;
      }
      default:
        state.phase = 'post_action';
        return true;
    }
  }

  function peekThreeCards(state, deckType) {
    if (state.phase !== 'pre_roll' || state.mode !== 'advanced') return null;
    const player = currentPlayer(state);
    if (player.tokenId !== 'jam' || !player.powerReady) return null;
    player.powerReady = false;
    const cards = state.decks[deckType].slice(0, 3);
    state.peekModal = { deckType, cards };
    addLog(state, `🏆 ${player.name} با «جامِ جَم» ۳ کارت بالای ${deckType === 'chance' ? 'پیک سروش' : 'گنج‌نامه'} را دید.`, 'epic');
    return cards;
  }

  function reorderPeekedCards(state, deckType, orderedIds) {
    if (!state.peekModal || state.peekModal.deckType !== deckType) return false;
    const topThree = state.decks[deckType].slice(0, 3);
    const reordered = [];
    for (const id of orderedIds) {
      const found = topThree.find((c) => c.id === id);
      if (found) reordered.push(found);
    }
    if (reordered.length !== topThree.length) return false;
    state.decks[deckType].splice(0, 3, ...reordered);
    state.peekModal = null;
    return true;
  }

  function flyWithArash(state, targetRailroadId) {
    if (state.phase !== 'pre_roll' || state.mode !== 'advanced') return false;
    const player = currentPlayer(state);
    if (player.tokenId !== 'arash' || !player.powerReady || player.inJail) return false;
    if (!RAILROAD_TILES.includes(player.position) || !RAILROAD_TILES.includes(targetRailroadId)) return false;
    if (player.position === targetRailroadId) return false;

    player.powerReady = false;
    addLog(state, `🏹 ${player.name} با «کمانِ آرش» از «${TILES[player.position].name}» به «${TILES[targetRailroadId].name}» پرواز کرد!`, 'epic');
    movePlayerTo(state, player, targetRailroadId, { collectGo: true });
    return true;
  }

  function leaveJail(state, method) {
    if (state.phase !== 'pre_roll') return false;
    const player = currentPlayer(state);
    if (!player.inJail) return false;

    if (method === 'simurgh' && state.mode === 'advanced' && player.tokenId === 'simurgh' && player.powerReady) {
      player.powerReady = false;
      player.inJail = false;
      player.jailTurns = 0;
      addLog(state, `🪶 ${player.name} با «بالِ رهایی» پر سیمرغ بی‌هزینه از چاه بیژن آزاد شد!`, 'epic');
      return true;
    }

    if (method === 'card' && player.jailFreeCards.length > 0) {
      const deckType = player.jailFreeCards.pop();
      const template = deckType === 'chance' ? CHANCE_CARDS.find((c) => c.id === 'c9') : CHEST_CARDS.find((c) => c.id === 'g5');
      if (template) state.decks[deckType].push(cloneCard(template, deckType));
      player.inJail = false;
      player.jailTurns = 0;
      addLog(state, `🗝️ ${player.name} با کارت آزادی از چاه بیژن رها شد.`, 'good');
      return true;
    }

    if (method === 'pay' && player.money >= 50) {
      player.money -= 50;
      player.inJail = false;
      player.jailTurns = 0;
      addLog(state, `💰 ${player.name} ۵۰ زر پرداخت کرد و از چاه بیژن آزاد شد.`, 'info');
      return true;
    }

    return false;
  }

  function canBuildOnTile(state, playerId, tileId) {
    const tile = TILES[tileId];
    if (!tile || tile.type !== 'property') return { ok: false, reason: 'سرزمین قابل ساخت نیست.' };
    const prop = state.properties[tileId];
    if (prop.ownerId !== playerId) return { ok: false, reason: 'مالک این سرزمین نیستید.' };
    if (!hasMonopoly(state, playerId, tile.group)) return { ok: false, reason: 'تمام سرزمین‌های این گروه رنگی را ندارید.' };
    if (hasAnyMortgagedInGroup(state, tile.group)) return { ok: false, reason: 'یکی از املاک این گروه در رهن است.' };
    if (prop.level >= 5) return { ok: false, reason: 'دژ شاهی قبلاً ساخته شده است.' };

    const groupLevels = getGroupTiles(tile.group).map((t) => state.properties[t.id].level);
    const minLevel = Math.min(...groupLevels);
    if (prop.level > minLevel) return { ok: false, reason: 'طبق قانون ساخت متوازن، ابتدا سرزمین‌های کم‌بناتر گروه را ارتقا دهید.' };

    if (prop.level < 4 && state.bankSupply.caravanserais <= 0) {
      return { ok: false, reason: 'کاروانسراهای بانک تمام شده است.' };
    }
    if (prop.level === 4 && state.bankSupply.fortresses <= 0) {
      return { ok: false, reason: 'دژهای شاهی بانک تمام شده است.' };
    }

    const player = state.players.find((p) => p.id === playerId);
    const kavehDiscount = state.mode === 'advanced' && player.tokenId === 'kaveh' && player.powerReady ? 25 : 0;
    const cost = Math.max(10, tile.buildCost - kavehDiscount);

    if (player.money < cost) return { ok: false, reason: `نقدینگی کافی نیست (${cost} زر لازم است).` };
    return { ok: true, cost, kavehDiscount };
  }

  function buildOnTile(state, tileId) {
    if (state.phase !== 'pre_roll' && state.phase !== 'post_action') return false;
    const player = currentPlayer(state);
    const check = canBuildOnTile(state, player.id, tileId);
    if (!check.ok) return false;

    const tile = TILES[tileId];
    const prop = state.properties[tileId];
    player.money -= check.cost;
    if (check.kavehDiscount > 0) player.powerReady = false;

    if (prop.level < 4) {
      prop.level += 1;
      state.bankSupply.caravanserais -= 1;
      addLog(
        state,
        `🏕️ ${player.name} در «${tile.name}» کاروانسرای شماره ${prop.level} را ساخت (${check.cost} زر).`,
        'good'
      );
    } else {
      prop.level = 5;
      state.bankSupply.caravanserais += 4;
      state.bankSupply.fortresses -= 1;
      addLog(state, `🏯 ${player.name} در «${tile.name}» دژِ شاهی برافراشت!`, 'epic');

      if (state.mode === 'advanced' && !prop.fortAwarded) {
        prop.fortAwarded = true;
        player.farrahBadges += 1;
        addLog(state, `🌟 ساخت دژ شاهی به ${player.name} یک «نشان فَرّهٔ ایزدی» بخشید (${player.farrahBadges}/۳)!`, 'victory');
        if (!player.firstFortressBuilt) {
          player.firstFortressBuilt = true;
          advanceHaftKhan(state, player, 'ساخت نخستین دژ شاهی');
        }
        checkVictory(state);
      }
    }
    return true;
  }

  function sellBuilding(state, tileId) {
    const player = currentPlayer(state);
    const tile = TILES[tileId];
    const prop = state.properties[tileId];
    if (!tile || tile.type !== 'property' || prop.ownerId !== player.id || prop.level <= 0) return false;

    const groupLevels = getGroupTiles(tile.group).map((t) => state.properties[t.id].level);
    const maxLevel = Math.max(...groupLevels);
    if (prop.level < maxLevel) return false;

    const refund = Math.floor(tile.buildCost / 2);
    if (prop.level === 5) {
      if (state.bankSupply.caravanserais < 4) return false;
      prop.level = 4;
      state.bankSupply.fortresses += 1;
      state.bankSupply.caravanserais -= 4;
    } else {
      prop.level -= 1;
      state.bankSupply.caravanserais += 1;
    }
    player.money += refund;
    addLog(state, `🧱 ${player.name} یک بنای «${tile.name}» را به قیمت ${refund} زر به بانک فروخت.`, 'info');
    return true;
  }

  function toggleMortgage(state, tileId) {
    const player = currentPlayer(state);
    const tile = TILES[tileId];
    const prop = state.properties[tileId];
    if (!prop || prop.ownerId !== player.id) return false;

    if (!prop.mortgaged) {
      if (tile.group && tile.type === 'property') {
        const hasBuildings = getGroupTiles(tile.group).some((t) => state.properties[t.id].level > 0);
        if (hasBuildings) return false;
      }
      prop.mortgaged = true;
      player.money += tile.mortgage;
      addLog(state, `📜 ${player.name} ملک «${tile.name}» را به ارزش ${tile.mortgage} زر رهن داد.`, 'warn');
      return true;
    } else {
      const payoff = Math.ceil(tile.mortgage * 1.1);
      if (player.money < payoff) return false;
      player.money -= payoff;
      prop.mortgaged = false;
      addLog(state, `📜 ${player.name} ملک «${tile.name}» را با پرداخت ${payoff} زر از رهن خارج کرد.`, 'good');
      return true;
    }
  }

  function formPact(state, p1Id, p2Id) {
    if (state.mode !== 'advanced' || p1Id === p2Id) return false;
    if (hasActivePact(state, p1Id, p2Id)) return false;
    const p1 = state.players.find((p) => p.id === p1Id);
    const p2 = state.players.find((p) => p.id === p2Id);
    if (!p1 || !p2 || p1.bankrupt || p2.bankrupt) return false;

    state.pacts.push({ p1: p1Id, p2: p2Id, roundsRemaining: 3 });
    addLog(state, `🤝 «درفش صلح و پیمان» به مدت ۳ دور میان ${p1.name} و ${p2.name} بسته شد.`, 'good');
    return true;
  }

  function breakPact(state, breakerId, partnerId) {
    const idx = state.pacts.findIndex(
      (p) =>
        p.roundsRemaining > 0 &&
        ((p.p1 === breakerId && p.p2 === partnerId) || (p.p1 === partnerId && p.p2 === breakerId))
    );
    if (idx === -1) return false;
    const breaker = state.players.find((p) => p.id === breakerId);
    state.pacts.splice(idx, 1);
    addLog(state, `💔 ${breaker.name} پیمان صلح را شکست و ۱۰۰ زر تاوان پیمان‌شکنی می‌دهد!`, 'danger');
    applyPayment(state, breaker, 100, null, 'جریمهٔ پیمان‌شکنی');
    return true;
  }

  function executeTrade(state, { fromId, toId, offerMoney = 0, requestMoney = 0, offerTileIds = [], requestTileIds = [] }) {
    const p1 = state.players.find((p) => p.id === fromId);
    const p2 = state.players.find((p) => p.id === toId);
    if (!p1 || !p2 || p1.bankrupt || p2.bankrupt || p1.id === p2.id) return false;
    if (offerMoney < 0 || requestMoney < 0) return false;
    if (p1.money < offerMoney || p2.money < requestMoney) return false;

    for (const id of offerTileIds) {
      const prop = state.properties[id];
      if (!prop || prop.ownerId !== p1.id || prop.level > 0) return false;
    }
    for (const id of requestTileIds) {
      const prop = state.properties[id];
      if (!prop || prop.ownerId !== p2.id || prop.level > 0) return false;
    }

    p1.money = p1.money - offerMoney + requestMoney;
    p2.money = p2.money - requestMoney + offerMoney;
    for (const id of offerTileIds) state.properties[id].ownerId = p2.id;
    for (const id of requestTileIds) state.properties[id].ownerId = p1.id;

    addLog(state, `⚖️ معاملهٔ دیپلماتیک بین ${p1.name} و ${p2.name} با موفقیت انجام شد.`, 'good');
    return true;
  }

  function endTurn(state) {
    if (state.phase !== 'post_action') return false;
    const player = currentPlayer(state);

    if (state.rolledDoublesThisTurn && !player.inJail) {
      state.rolledDoublesThisTurn = false;
      state.phase = 'pre_roll';
      addLog(state, `🎲 به پاس تاس جفت، ${player.name} یک بار دیگر تاس می‌اندازد!`, 'info');
      return true;
    }

    advanceTurn(state, false);
    return true;
  }

  function advanceTurn(state, forceNext) {
    if (state.phase === 'game_over') return;
    const prevPlayer = currentPlayer(state);

    // Decrement pact durations when p1 starts/finishes a full turn cycle
    for (let i = state.pacts.length - 1; i >= 0; i--) {
      if (state.pacts[i].p1 === prevPlayer.id) {
        state.pacts[i].roundsRemaining -= 1;
        if (state.pacts[i].roundsRemaining <= 0) {
          const pA = state.players.find((p) => p.id === state.pacts[i].p1);
          const pB = state.players.find((p) => p.id === state.pacts[i].p2);
          addLog(state, `🕊️ مدت پیمان صلح میان ${pA.name} و ${pB.name} به پایان رسید.`, 'info');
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

  // Smart AI decision step: executes one logical AI action per call so the UI can animate smoothly
  function stepAI(state) {
    if (state.phase === 'game_over') return false;

    if (state.phase === 'auction' && state.auction) {
      const auc = state.auction;
      const bidderId = auc.eligibleIds[auc.turnCursor];
      const bidder = state.players.find((p) => p.id === bidderId);
      if (!bidder || !bidder.isAI) return false;
      const tile = TILES[auc.tileId];
      const maxWilling = Math.min(bidder.money - 120, Math.floor(tile.price * 1.15));
      const nextBid = auc.highestBid === 0 ? 10 : auc.highestBid + 10;
      if (auc.highestBidderId !== bidder.id && nextBid <= maxWilling && nextBid >= 10) {
        return placeAuctionBid(state, bidder.id, nextBid);
      }
      return passAuctionBid(state, bidder.id);
    }

    const player = currentPlayer(state);
    if (!player.isAI) return false;

    if (state.phase === 'pre_roll') {
      if (player.inJail) {
        if (player.tokenId === 'simurgh' && player.powerReady) {
          leaveJail(state, 'simurgh');
        } else if (player.jailFreeCards.length > 0) {
          leaveJail(state, 'card');
        } else if (player.money > 400 && player.jailTurns >= 1) {
          leaveJail(state, 'pay');
        }
      }
      // Build if holding monopoly and healthy cash reserve
      for (const tile of TILES) {
        if (tile.type === 'property') {
          const check = canBuildOnTile(state, player.id, tile.id);
          if (check.ok && player.money - check.cost >= 250) {
            buildOnTile(state, tile.id);
            return true;
          }
        }
      }
      startRoll(state);
      return true;
    }

    if (state.phase === 'dice_decision') {
      confirmDiceMove(state);
      return true;
    }

    if (state.phase === 'landed_unowned') {
      const tile = TILES[player.position];
      const discount = state.mode === 'advanced' && player.tokenId === 'derafsh' && player.powerReady ? 20 : 0;
      if (player.money - (tile.price - discount) >= 120) {
        buyCurrentProperty(state);
      } else {
        declineAndStartAuction(state);
      }
      return true;
    }

    if (state.phase === 'rent_decision' && state.pendingRent) {
      if (state.pendingRent.canUseGorz && state.pendingRent.amount >= 40) {
        resolveRentDecision(state, 'gorz');
      } else if (state.pendingRent.ownerOnTile && state.pendingRent.amount >= 100) {
        resolveRentDecision(state, 'duel_rent');
      } else {
        resolveRentDecision(state, 'pay');
      }
      return true;
    }

    if (state.phase === 'card_drawn') {
      resolveDrawnCard(state);
      return true;
    }

    if (state.phase === 'duel_offer') {
      resolveDuelOffer(state, player.money >= 150);
      return true;
    }

    if (state.phase === 'debt' && state.pendingDebt) {
      // Try mortgaging or selling buildings to survive
      for (const [idStr, prop] of Object.entries(state.properties)) {
        if (prop.ownerId === player.id && !prop.mortgaged && prop.level === 0) {
          toggleMortgage(state, Number(idStr));
          if (settleDebt(state)) return true;
        }
      }
      for (const [idStr, prop] of Object.entries(state.properties)) {
        if (prop.ownerId === player.id && prop.level > 0) {
          sellBuilding(state, Number(idStr));
          if (settleDebt(state)) return true;
        }
      }
      if (!settleDebt(state)) {
        declareBankruptcy(state);
      }
      return true;
    }

    if (state.phase === 'post_action') {
      endTurn(state);
      return true;
    }

    return false;
  }

  return {
    COLOR_GROUPS,
    TILES,
    TOKENS,
    SANCTUARY_TILES,
    RAILROAD_TILES,
    UTILITY_TILES,
    MAX_CYCLES,
    TARGET_FARRAH_BADGES,
    createGame,
    currentPlayer,
    getActivePlayers,
    hasMonopoly,
    hasActivePact,
    calculateRent,
    calculatePlayerNetWorth,
    buildStandings,
    startRoll,
    useFarrahReroll,
    useRakhshShift,
    confirmDiceMove,
    buyCurrentProperty,
    declineAndStartAuction,
    placeAuctionBid,
    passAuctionBid,
    swapChanceCardWithSimurgh,
    resolveDrawnCard,
    resolveRentDecision,
    resolveDuelOffer,
    peekThreeCards,
    reorderPeekedCards,
    flyWithArash,
    leaveJail,
    canBuildOnTile,
    buildOnTile,
    sellBuilding,
    toggleMortgage,
    formPact,
    breakPact,
    executeTrade,
    settleDebt,
    declareBankruptcy,
    endTurn,
    stepAI
  };
});
