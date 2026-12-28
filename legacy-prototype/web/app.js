(function () {
  'use strict';

  const Data = window.MolkData;
  const Engine = window.MolkEngine;

  const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  function toFa(val) {
    return String(val).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);
  }

  let state = null;
  let selectedTileId = 0;
  let aiTimer = null;
  let manualModal = null; // 'setup' | 'manage' | 'diplomacy' | 'rulebook' | null

  const dom = {
    board: document.getElementById('board'),
    cycleNum: document.getElementById('cycle-num'),
    chanceCount: document.getElementById('chance-count'),
    chestCount: document.getElementById('chest-count'),
    turnToken: document.getElementById('turn-token'),
    turnPlayerName: document.getElementById('turn-player-name'),
    turnPhaseLabel: document.getElementById('turn-phase-label'),
    die1: document.getElementById('die-1'),
    die2: document.getElementById('die-2'),
    diceSum: document.getElementById('dice-sum'),
    actionButtons: document.getElementById('action-buttons'),
    powerBar: document.getElementById('power-bar'),
    khanSteps: document.getElementById('khan-steps'),
    haftKhanStrip: document.getElementById('haft-khan-strip'),
    gameLog: document.getElementById('game-log'),
    playersList: document.getElementById('players-list'),
    inspectorBody: document.getElementById('inspector-body'),
    modalBackdrop: document.getElementById('modal-backdrop'),
    modalBox: document.getElementById('modal-box'),
    btnNewGame: document.getElementById('btn-new-game'),
    btnManageProps: document.getElementById('btn-manage-props'),
    btnDiplomacy: document.getElementById('btn-diplomacy'),
    btnRulebook: document.getElementById('btn-rulebook')
  };

  function getGridPosition(id) {
    if (id === 0) return { row: 11, col: 11, edge: 'corner', isCorner: true };
    if (id >= 1 && id <= 9) return { row: 11, col: 11 - id, edge: 'bottom', isCorner: false };
    if (id === 10) return { row: 11, col: 1, edge: 'corner', isCorner: true };
    if (id >= 11 && id <= 19) return { row: 11 - (id - 10), col: 1, edge: 'left', isCorner: false };
    if (id === 20) return { row: 1, col: 1, edge: 'corner', isCorner: true };
    if (id >= 21 && id <= 29) return { row: 1, col: 1 + (id - 20), edge: 'top', isCorner: false };
    if (id === 30) return { row: 1, col: 11, edge: 'corner', isCorner: true };
    return { row: 1 + (id - 30), col: 11, edge: 'right', isCorner: false };
  }

  function getTileIcon(tile) {
    switch (tile.type) {
      case 'go': return '☀️';
      case 'jail': return '⛓️';
      case 'free': return '🛡️';
      case 'go_jail': return '🕳️';
      case 'chance': return '🕊️';
      case 'chest': return '📜';
      case 'tax': return '⚖️';
      case 'railroad': return '🐎';
      case 'utility': return tile.id === 12 ? '💧' : '🔥';
      default: return tile.isMazandaran ? '🌲' : '';
    }
  }

  function getTokenInfo(tokenId) {
    return Data.TOKENS.find((t) => t.id === tokenId) || Data.TOKENS[0];
  }

  function initDefaultGame() {
    clearTimeout(aiTimer);
    manualModal = null;
    state = Engine.createGame({
      mode: 'advanced',
      players: [
        { id: 'p1', name: 'رستم (شما)', tokenId: 'gorz', isAI: false },
        { id: 'p2', name: 'تهمینه', tokenId: 'simurgh', isAI: true },
        { id: 'p3', name: 'کیخسرو', tokenId: 'taj', isAI: true },
        { id: 'p4', name: 'آرش', tokenId: 'arash', isAI: true }
      ]
    });
    selectedTileId = 0;
    renderAll();
    scheduleAIIfNeeded();
  }

  function renderAll() {
    renderBoard();
    renderCenter();
    renderPlayers();
    renderInspector();
    renderActiveModal();
  }

  function renderBoard() {
    // Remove previously rendered tiles while keeping .board-center intact
    const oldTiles = dom.board.querySelectorAll('.tile');
    oldTiles.forEach((el) => el.remove());

    const activePlayer = Engine.currentPlayer(state);

    for (const tile of Data.TILES) {
      const pos = getGridPosition(tile.id);
      const el = document.createElement('div');
      const prop = state.properties[tile.id];

      el.className = `tile edge-${pos.edge}${pos.isCorner ? ' corner' : ''}${
        prop && prop.mortgaged ? ' mortgaged' : ''
      }${selectedTileId === tile.id ? ' selected-tile' : ''}`;
      el.style.gridRow = String(pos.row);
      el.style.gridColumn = String(pos.col);
      el.dataset.tileId = String(tile.id);

      // Color band for colored properties
      if (tile.type === 'property' && tile.group) {
        const groupInfo = Data.COLOR_GROUPS[tile.group];
        const band = document.createElement('div');
        band.className = 'tile-band';
        band.style.background = groupInfo.color;
        band.style.color = groupInfo.textColor;
        if (prop && prop.level > 0) {
          band.textContent = prop.level === 5 ? '🏯' : '🏕️'.repeat(prop.level);
        }
        el.appendChild(band);
      }

      const content = document.createElement('div');
      content.className = 'tile-content';

      const nameEl = document.createElement('div');
      nameEl.className = 'tile-name';
      nameEl.textContent = tile.name;
      content.appendChild(nameEl);

      const iconStr = getTileIcon(tile);
      if (iconStr) {
        const iconEl = document.createElement('div');
        iconEl.className = 'tile-icon';
        iconEl.textContent = iconStr;
        content.appendChild(iconEl);
      }

      if (tile.price) {
        const priceEl = document.createElement('div');
        priceEl.className = 'tile-price';
        priceEl.textContent = `${toFa(tile.price)} زر`;
        content.appendChild(priceEl);
      } else if (tile.amount) {
        const taxEl = document.createElement('div');
        taxEl.className = 'tile-price';
        taxEl.textContent = `${toFa(tile.amount)} زر`;
        content.appendChild(taxEl);
      }

      el.appendChild(content);

      // Owner indicator bar
      if (prop && prop.ownerId) {
        const owner = state.players.find((p) => p.id === prop.ownerId);
        if (owner) {
          const ownerBar = document.createElement('div');
          ownerBar.className = 'tile-owner-bar';
          ownerBar.style.background = getTokenInfo(owner.tokenId).color;
          el.appendChild(ownerBar);
        }
      }

      // Tokens on this tile
      const playersHere = state.players.filter((p) => !p.bankrupt && p.position === tile.id);
      if (playersHere.length > 0) {
        const tokenBox = document.createElement('div');
        tokenBox.className = 'tile-tokens';
        for (const pl of playersHere) {
          const tok = getTokenInfo(pl.tokenId);
          const chip = document.createElement('span');
          chip.className = `token-chip${pl.id === activePlayer.id ? ' active-turn' : ''}`;
          chip.style.background = tok.color;
          chip.title = `${pl.name} (${tok.name})${pl.inJail ? ' — در چاه بیژن' : ''}`;
          chip.textContent = tok.symbol;
          tokenBox.appendChild(chip);
        }
        el.appendChild(tokenBox);
      }

      el.addEventListener('click', () => {
        selectedTileId = tile.id;
        renderBoard();
        renderInspector();
      });

      dom.board.appendChild(el);
    }
  }

  function renderCenter() {
    const player = Engine.currentPlayer(state);
    const token = getTokenInfo(player.tokenId);

    dom.cycleNum.textContent =
      state.mode === 'advanced'
        ? `${toFa(Math.min(state.cycle, Engine.MAX_CYCLES))} / ${toFa(Engine.MAX_CYCLES)}`
        : 'کلاسیک';
    dom.chanceCount.textContent = `${toFa(state.decks.chance.length)} کارت`;
    dom.chestCount.textContent = `${toFa(state.decks.chest.length)} کارت`;

    dom.turnToken.textContent = token.symbol;
    dom.turnToken.style.borderColor = token.color;
    dom.turnPlayerName.textContent = `${player.name}${player.isAI ? ' (هوش مصنوعی)' : ''}`;

    const phaseLabels = {
      pre_roll: player.inJail ? 'در چاه بیژن — تصمیم خروج یا تاس' : 'آمادهٔ پرتاب تاس',
      dice_decision: 'انتخاب حرکت یا بهره‌گیری از فَرّه / رخش',
      landed_unowned: 'سرزمین آزاد — خرید یا مزایده',
      rent_decision: 'تصمیم راهداری / گرز گاوسار / دوئل',
      card_drawn: 'رویدادِ کشیده‌شده',
      duel_offer: 'چالش دوئل پهلوانی',
      auction: 'مزایدهٔ عمومی سرزمین',
      debt: 'نیاز به تأمین نقدینگی برای پرداخت بدهی',
      post_action: state.rolledDoublesThisTurn ? 'آمادهٔ پرتاب مجدد (تاس جفت)' : 'مدیریت املاک یا پایان نوبت',
      game_over: 'پایان نبرد و اعلام شهریار'
    };
    dom.turnPhaseLabel.textContent = phaseLabels[state.phase] || '';

    dom.die1.textContent = toFa(state.lastDice[0]);
    dom.die2.textContent = toFa(state.lastDice[1]);
    const effectiveSum = state.lastDice[0] + state.lastDice[1] + state.movementShift;
    dom.diceSum.textContent = `مجموع: ${toFa(effectiveSum)}${
      state.movementShift !== 0 ? ` (${state.movementShift > 0 ? '+۱' : '-۱'} رخش)` : ''
    }`;

    // Action buttons
    dom.actionButtons.innerHTML = '';
    dom.powerBar.innerHTML = '';

    if (!player.isAI && state.phase !== 'game_over') {
      if (state.phase === 'pre_roll') {
        if (player.inJail) {
          addActionBtn('🎲 تاس برای جفت', 'btn-gold', () => {
            animateDice();
            Engine.startRoll(state);
            afterStateChange();
          });
          if (player.money >= 50) {
            addActionBtn('💰 خروج با ۵۰ زر', 'btn-teal', () => {
              Engine.leaveJail(state, 'pay');
              afterStateChange();
            });
          }
          if (player.jailFreeCards.length > 0) {
            addActionBtn('🗝️ کارت آزادی', 'btn-outline', () => {
              Engine.leaveJail(state, 'card');
              afterStateChange();
            });
          }
          if (state.mode === 'advanced' && player.tokenId === 'simurgh' && player.powerReady) {
            addActionBtn('🪶 رهایی با پر سیمرغ', 'btn-gold', () => {
              Engine.leaveJail(state, 'simurgh');
              afterStateChange();
            });
          }
        } else {
          addActionBtn('🎲 پرتاب تاس', 'btn-gold', () => {
            animateDice();
            Engine.startRoll(state);
            afterStateChange();
          });
          if (state.mode === 'advanced' && player.tokenId === 'jam' && player.powerReady) {
            addPowerBtn('🏆 جام جم (پیک سروش)', () => openJamPeek('chance'));
            addPowerBtn('🏆 جام جم (گنج‌نامه)', () => openJamPeek('chest'));
          }
          if (
            state.mode === 'advanced' &&
            player.tokenId === 'arash' &&
            player.powerReady &&
            Engine.RAILROAD_TILES.includes(player.position)
          ) {
            addPowerBtn('🏹 پرواز با کمان آرش', () => openArashFlight());
          }
        }
      } else if (state.phase === 'dice_decision') {
        addActionBtn(`🐎 حرکت کن (${toFa(effectiveSum)} خانه)`, 'btn-gold', () => {
          Engine.confirmDiceMove(state);
          afterStateChange();
        });
        if (player.farrahRerollReady) {
          addPowerBtn('✨ بازپرتاب تاس ۱ (فَرّه)', () => {
            animateDice();
            Engine.useFarrahReroll(state, 0);
            afterStateChange();
          });
          addPowerBtn('✨ بازپرتاب تاس ۲ (فَرّه)', () => {
            animateDice();
            Engine.useFarrahReroll(state, 1);
            afterStateChange();
          });
        }
        if (player.tokenId === 'rakhsh' && player.powerReady) {
          addPowerBtn('🐎 رخش (+۱ خانه)', () => {
            Engine.useRakhshShift(state, 1);
            afterStateChange();
          });
          addPowerBtn('🐎 رخش (-۱ خانه)', () => {
            Engine.useRakhshShift(state, -1);
            afterStateChange();
          });
        }
      } else if (state.phase === 'landed_unowned') {
        const tile = Data.TILES[player.position];
        const disc = state.mode === 'advanced' && player.tokenId === 'derafsh' && player.powerReady ? 20 : 0;
        const cost = Math.max(0, tile.price - disc);
        const canBuy = player.money >= cost;
        addActionBtn(
          `🏰 خرید «${tile.name}» (${toFa(cost)} زر)`,
          'btn-gold',
          () => {
            Engine.buyCurrentProperty(state);
            afterStateChange();
          },
          !canBuy
        );
        addActionBtn('🔨 واگذاری به مزایده', 'btn-crimson', () => {
          Engine.declineAndStartAuction(state);
          afterStateChange();
        });
      } else if (state.phase === 'rent_decision' && state.pendingRent) {
        const pr = state.pendingRent;
        addActionBtn(`💰 پرداخت کامل (${toFa(pr.amount)} زر)`, 'btn-crimson', () => {
          Engine.resolveRentDecision(state, 'pay');
          afterStateChange();
        });
        if (pr.canUseGorz) {
          addPowerBtn(`🔨 گرز گاوسار (نصف: ${toFa(Math.ceil(pr.amount / 2))} زر)`, () => {
            Engine.resolveRentDecision(state, 'gorz');
            afterStateChange();
          });
        }
        if (pr.ownerOnTile) {
          addPowerBtn('⚔️ دوئل معافیت از اجاره', () => {
            Engine.resolveRentDecision(state, 'duel_rent');
            afterStateChange();
          });
        }
      } else if (state.phase === 'post_action') {
        if (state.rolledDoublesThisTurn && !player.inJail) {
          addActionBtn('🎲 پرتاب مجدد (تاس جفت)', 'btn-gold', () => {
            Engine.endTurn(state);
            afterStateChange();
          });
        } else {
          addActionBtn('⏭️ پایان نوبت', 'btn-teal', () => {
            Engine.endTurn(state);
            afterStateChange();
          });
        }
      }
    }

    // Haft Khan Strip
    dom.haftKhanStrip.style.display = state.mode === 'advanced' ? 'flex' : 'none';
    if (state.mode === 'advanced') {
      dom.khanSteps.innerHTML = '';
      for (let step = 1; step <= 7; step++) {
        const stepDiv = document.createElement('div');
        stepDiv.className = `khan-step${step === 4 || step === 7 ? ' milestone' : ''}`;
        stepDiv.title = Data.HAFT_KHAN_NAMES[step];
        const label = document.createElement('div');
        label.textContent = step === 4 ? '۴ ✨' : step === 7 ? '۷ 🌟' : toFa(step);
        stepDiv.appendChild(label);

        const pips = document.createElement('div');
        pips.className = 'khan-pips';
        for (const p of state.players) {
          if (!p.bankrupt && p.haftKhan === step) {
            const pip = document.createElement('span');
            pip.textContent = getTokenInfo(p.tokenId).symbol;
            pip.title = p.name;
            pips.appendChild(pip);
          }
        }
        stepDiv.appendChild(pips);
        dom.khanSteps.appendChild(stepDiv);
      }
    }

    // Event Log
    dom.gameLog.innerHTML = '';
    for (const entry of state.logs.slice(0, 35)) {
      const div = document.createElement('div');
      div.className = `log-item ${entry.type}`;
      div.textContent = entry.text;
      dom.gameLog.appendChild(div);
    }
  }

  function addActionBtn(label, cls, onClick, disabled = false) {
    const btn = document.createElement('button');
    btn.className = `btn ${cls}`;
    btn.textContent = label;
    btn.disabled = disabled;
    btn.addEventListener('click', onClick);
    dom.actionButtons.appendChild(btn);
  }

  function addPowerBtn(label, onClick) {
    const btn = document.createElement('button');
    btn.className = 'btn btn-sm btn-outline';
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    dom.powerBar.appendChild(btn);
  }

  function animateDice() {
    dom.die1.classList.remove('rolling');
    dom.die2.classList.remove('rolling');
    void dom.die1.offsetWidth;
    dom.die1.classList.add('rolling');
    dom.die2.classList.add('rolling');
  }

  function renderPlayers() {
    dom.playersList.innerHTML = '';
    const active = Engine.currentPlayer(state);

    for (const p of state.players) {
      const tok = getTokenInfo(p.tokenId);
      const card = document.createElement('div');
      card.className = `player-card${p.id === active.id && !p.bankrupt ? ' active' : ''}${
        p.bankrupt ? ' bankrupt' : ''
      }`;

      const ownedCount = Object.values(state.properties).filter((pr) => pr.ownerId === p.id).length;
      const pacts = state.pacts.filter((pc) => pc.roundsRemaining > 0 && (pc.p1 === p.id || pc.p2 === p.id));

      card.innerHTML = `
        <div class="player-top">
          <div class="player-identity">
            <span class="token-chip" style="background:${tok.color}">${tok.symbol}</span>
            <span>${p.name}</span>
          </div>
          <div class="player-money">${p.bankrupt ? 'ورشکست' : `${toFa(p.money)} زر`}</div>
        </div>
        <div class="player-badges">
          <span class="badge-pill">${tok.name}</span>
          <span class="badge-pill">🏰 ${toFa(ownedCount)} ملک</span>
          ${
            state.mode === 'advanced'
              ? `<span class="badge-pill farrah">🌟 فَرّه: ${toFa(p.farrahBadges)}/۳</span>
                 <span class="badge-pill">⚔️ خوان ${toFa(p.haftKhan)}/۷</span>
                 <span class="badge-pill ${p.powerReady ? 'ready' : ''}">${
                   p.powerReady ? '⚡ قدرت آماده' : '⏳ قدرت مصرف‌شده'
                 }</span>`
              : ''
          }
          ${p.inJail ? '<span class="badge-pill">⛓️ در چاه بیژن</span>' : ''}
          ${p.taxImmunity > 0 ? `<span class="badge-pill ready">📜 مصونیت مالیات (${toFa(p.taxImmunity)})</span>` : ''}
          ${p.jailFreeCards.length > 0 ? `<span class="badge-pill ready">🗝️ کارت آزادی (${toFa(p.jailFreeCards.length)})</span>` : ''}
          ${pacts.length > 0 ? '<span class="badge-pill ready">🤝 هم‌پیمان</span>' : ''}
        </div>
      `;
      dom.playersList.appendChild(card);
    }
  }

  function renderInspector() {
    const tile = Data.TILES[selectedTileId];
    if (!tile) return;

    const prop = state.properties[tile.id];
    const groupInfo = tile.group ? Data.COLOR_GROUPS[tile.group] : null;
    const owner = prop && prop.ownerId ? state.players.find((p) => p.id === prop.ownerId) : null;
    const activePlayer = Engine.currentPlayer(state);

    let html = '';
    if (groupInfo) {
      html += `<div class="deed-header" style="background:${groupInfo.color};color:${groupInfo.textColor}">
        ${tile.name} <small>(${groupInfo.name})</small>
      </div>`;
    } else {
      html += `<div class="deed-header" style="background:#264066;color:#f3d27a">${tile.name}</div>`;
    }

    if (tile.type === 'property') {
      html += `
        <table class="deed-table">
          <tr><td>قیمت خرید</td><td>${toFa(tile.price)} زر</td></tr>
          <tr><td>هزینهٔ ساخت هر بنا</td><td>${toFa(tile.buildCost)} زر</td></tr>
          <tr><td>اجارهٔ پایه (گروه کامل: ۲×)</td><td>${toFa(tile.rents[0])} زر</td></tr>
          <tr><td>با ۱ کاروانسرا</td><td>${toFa(tile.rents[1])} زر</td></tr>
          <tr><td>با ۲ کاروانسرا</td><td>${toFa(tile.rents[2])} زر</td></tr>
          <tr><td>با ۳ کاروانسرا</td><td>${toFa(tile.rents[3])} زر</td></tr>
          <tr><td>با ۴ کاروانسرا</td><td>${toFa(tile.rents[4])} زر</td></tr>
          <tr><td>با دژِ شاهی (اعطای ۱ فَرّه)</td><td>${toFa(tile.rents[5])} زر</td></tr>
          <tr><td>ارزش رهن</td><td>${toFa(tile.mortgage)} زر</td></tr>
        </table>
      `;
    } else if (tile.type === 'railroad') {
      html += `
        <table class="deed-table">
          <tr><td>قیمت خرید</td><td>${toFa(tile.price)} زر</td></tr>
          <tr><td>راهداری (۱ / ۲ / ۳ / ۴ راه)</td><td>۲۵ / ۵۰ / ۱۰۰ / ۲۰۰ زر</td></tr>
          <tr><td>ارزش رهن</td><td>${toFa(tile.mortgage)} زر</td></tr>
        </table>
      `;
    } else if (tile.type === 'utility') {
      html += `
        <table class="deed-table">
          <tr><td>قیمت خرید</td><td>${toFa(tile.price)} زر</td></tr>
          <tr><td>با ۱ منبع ایزدی</td><td>۴ × مجموع تاس</td></tr>
          <tr><td>با هر ۲ منبع ایزدی</td><td>۱۰ × مجموع تاس</td></tr>
          <tr><td>ارزش رهن</td><td>${toFa(tile.mortgage)} زر</td></tr>
        </table>
      `;
    }

    if (prop) {
      html += `<div><strong>مالک:</strong> ${
        owner ? `${getTokenInfo(owner.tokenId).symbol} ${owner.name}` : 'آزاد (متعلق به خزانه)'
      }${prop.mortgaged ? ' — <span style="color:#f87171">در رهن</span>' : ''}</div>`;
    }

    html += `<div class="lore-quote">${tile.lore}</div>`;

    // Quick management buttons if owned by active human player
    if (
      prop &&
      owner &&
      owner.id === activePlayer.id &&
      !activePlayer.isAI &&
      (state.phase === 'pre_roll' || state.phase === 'post_action' || state.phase === 'debt')
    ) {
      html += `<div class="modal-actions" id="inspector-actions"></div>`;
    }

    dom.inspectorBody.innerHTML = html;

    const actionsEl = document.getElementById('inspector-actions');
    if (actionsEl) {
      if (tile.type === 'property' && (state.phase === 'pre_roll' || state.phase === 'post_action')) {
        const check = Engine.canBuildOnTile(state, activePlayer.id, tile.id);
        const buildBtn = document.createElement('button');
        buildBtn.className = 'btn btn-sm btn-gold';
        buildBtn.textContent = check.ok ? `ساخت بنا (${toFa(check.cost)} زر)` : 'ساخت بنا';
        buildBtn.disabled = !check.ok;
        buildBtn.title = check.ok ? '' : check.reason;
        buildBtn.addEventListener('click', () => {
          Engine.buildOnTile(state, tile.id);
          afterStateChange();
        });
        actionsEl.appendChild(buildBtn);
      }

      if (prop.level > 0) {
        const sellBtn = document.createElement('button');
        sellBtn.className = 'btn btn-sm btn-outline';
        sellBtn.textContent = `فروش بنا (+${toFa(Math.floor(tile.buildCost / 2))} زر)`;
        sellBtn.addEventListener('click', () => {
          Engine.sellBuilding(state, tile.id);
          afterStateChange();
        });
        actionsEl.appendChild(sellBtn);
      }

      const mortBtn = document.createElement('button');
      mortBtn.className = 'btn btn-sm btn-outline';
      mortBtn.textContent = prop.mortgaged
        ? `خروج از رهن (-${toFa(Math.ceil(tile.mortgage * 1.1))} زر)`
        : `رهن به بانک (+${toFa(tile.mortgage)} زر)`;
      mortBtn.addEventListener('click', () => {
        Engine.toggleMortgage(state, tile.id);
        afterStateChange();
      });
      actionsEl.appendChild(mortBtn);
    }
  }

  function renderActiveModal() {
    const activePlayer = Engine.currentPlayer(state);

    // Priority 1: Engine interactive modals for human players (or Victory / Auction)
    if (state.phase === 'game_over' && state.winner) {
      showModal(buildVictoryModal());
      return;
    }

    if (state.peekModal && !activePlayer.isAI) {
      showModal(buildJamPeekModal());
      return;
    }

    if (state.phase === 'card_drawn' && state.pendingCard && !activePlayer.isAI) {
      showModal(buildCardModal());
      return;
    }

    if (state.phase === 'duel_offer' && state.pendingDuel && !activePlayer.isAI) {
      showModal(buildDuelModal());
      return;
    }

    if (state.phase === 'auction' && state.auction) {
      showModal(buildAuctionModal());
      return;
    }

    if (state.phase === 'debt' && state.pendingDebt && !activePlayer.isAI) {
      showModal(buildDebtModal());
      return;
    }

    // Priority 2: User-triggered manual modals
    if (manualModal === 'setup') {
      showModal(buildSetupModal());
      return;
    }
    if (manualModal === 'manage') {
      showModal(buildManageModal());
      return;
    }
    if (manualModal === 'diplomacy') {
      showModal(buildDiplomacyModal());
      return;
    }
    if (manualModal === 'rulebook') {
      showModal(buildRulebookModal());
      return;
    }

    hideModal();
  }

  function showModal(node) {
    dom.modalBox.innerHTML = '';
    dom.modalBox.appendChild(node);
    dom.modalBackdrop.classList.remove('hidden');
  }

  function hideModal() {
    dom.modalBackdrop.classList.add('hidden');
  }

  function buildCardModal() {
    const { card, deckType, canSwap } = state.pendingCard;
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">${deckType === 'chance' ? '🕊️ پیکِ سروش (شانس)' : '📜 گنج‌نامه و داد'}</div>
      </div>
      <div class="card-reveal ${deckType}">
        <h3>${card.title}</h3>
        <p>${card.text}</p>
      </div>
      <div class="modal-actions">
        ${canSwap ? '<button class="btn btn-outline" id="btn-simurgh-swap">🪶 تعویض کارت با پَرِ سیمرغ</button>' : ''}
        <button class="btn btn-gold" id="btn-apply-card">اجرای حکم کارت</button>
      </div>
    `;
    const swapBtn = wrap.querySelector('#btn-simurgh-swap');
    if (swapBtn) {
      swapBtn.addEventListener('click', () => {
        Engine.swapChanceCardWithSimurgh(state);
        afterStateChange();
      });
    }
    wrap.querySelector('#btn-apply-card').addEventListener('click', () => {
      Engine.resolveDrawnCard(state);
      afterStateChange();
    });
    return wrap;
  }

  function buildDuelModal() {
    const duel = state.pendingDuel;
    const challenger = state.players.find((p) => p.id === duel.challengerId);
    const tile = Data.TILES[duel.tileId];
    const opponents = duel.opponentIds.map((id) => state.players.find((p) => p.id === id));

    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">⚔️ دوئل پهلوانی در «${tile.name}»</div>
      </div>
      <p>${challenger.name} با حضور رقیب در این سرزمین روبه‌رو شده است. برنده ۵۰ زر و ۱ پله صعود در هفت‌خوان می‌گیرد!</p>
      <div class="modal-actions" id="duel-btns"></div>
    `;
    const btns = wrap.querySelector('#duel-btns');
    for (const opp of opponents) {
      const b = document.createElement('button');
      b.className = 'btn btn-crimson';
      b.textContent = `⚔️ نبرد با ${opp.name}`;
      b.addEventListener('click', () => {
        Engine.resolveDuelOffer(state, true, opp.id);
        afterStateChange();
      });
      btns.appendChild(b);
    }
    const skipBtn = document.createElement('button');
    skipBtn.className = 'btn btn-outline';
    skipBtn.textContent = 'عبور مسالمت‌آمیز';
    skipBtn.addEventListener('click', () => {
      Engine.resolveDuelOffer(state, false);
      afterStateChange();
    });
    btns.appendChild(skipBtn);
    return wrap;
  }

  function buildAuctionModal() {
    const auc = state.auction;
    const tile = Data.TILES[auc.tileId];
    const bidderId = auc.eligibleIds[auc.turnCursor];
    const bidder = state.players.find((p) => p.id === bidderId);
    const highestBidder = auc.highestBidderId ? state.players.find((p) => p.id === auc.highestBidderId) : null;
    const minNext = auc.highestBid === 0 ? 10 : auc.highestBid + 10;

    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">🔨 مزایدهٔ سرزمین «${tile.name}»</div>
        <span class="badge-pill">ارزش اسمی: ${toFa(tile.price)} زر</span>
      </div>
      <p>بالاترین پیشنهاد فعلی: <strong>${
        highestBidder ? `${toFa(auc.highestBid)} زر (${highestBidder.name})` : 'هنوز پیشنهادی ثبت نشده'
      }</strong></p>
      <p>نوبت تصمیم: <strong>${bidder.name}</strong> (نقدینگی: ${toFa(bidder.money)} زر)</p>
      <div class="modal-actions" id="auc-btns"></div>
    `;
    const btns = wrap.querySelector('#auc-btns');
    if (!bidder.isAI) {
      for (const step of [minNext, minNext + 20, minNext + 50]) {
        const b = document.createElement('button');
        b.className = 'btn btn-gold';
        b.textContent = `پیشنهاد ${toFa(step)} زر`;
        b.disabled = bidder.money < step;
        b.addEventListener('click', () => {
          Engine.placeAuctionBid(state, bidder.id, step);
          afterStateChange();
        });
        btns.appendChild(b);
      }
      const passBtn = document.createElement('button');
      passBtn.className = 'btn btn-crimson';
      passBtn.textContent = 'انصراف از مزایده';
      passBtn.addEventListener('click', () => {
        Engine.passAuctionBid(state, bidder.id);
        afterStateChange();
      });
      btns.appendChild(passBtn);
    } else {
      btns.innerHTML = `<span class="muted">هوش مصنوعی در حال سنجش پیشنهاد است...</span>`;
    }
    return wrap;
  }

  function buildDebtModal() {
    const debt = state.pendingDebt;
    const debtor = state.players.find((p) => p.id === debt.debtorId);
    const canPayNow = debtor.money >= debt.amount;

    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">⚠️ تسویهٔ بدهی (${debt.reason})</div>
      </div>
      <p>مبلغ بدهی: <strong>${toFa(debt.amount)} زر</strong> | نقدینگی فعلی شما: <strong>${toFa(debtor.money)} زر</strong></p>
      <p class="muted">برای پرداخت بدهی می‌توانید بناهای خود را بفروشید یا زمین‌ها را رهن دهید.</p>
      <div class="prop-list-grid" id="debt-props"></div>
      <div class="modal-actions">
        <button class="btn btn-gold" id="btn-settle-debt" ${canPayNow ? '' : 'disabled'}>✅ پرداخت بدهی</button>
        <button class="btn btn-crimson" id="btn-go-bankrupt">💀 اعلام ورشکستگی</button>
      </div>
    `;

    const grid = wrap.querySelector('#debt-props');
    for (const tile of Data.TILES) {
      const prop = state.properties[tile.id];
      if (!prop || prop.ownerId !== debtor.id) continue;
      const card = document.createElement('div');
      card.className = 'prop-manage-card';
      card.innerHTML = `<strong>${tile.name}</strong><small>${
        prop.mortgaged ? 'در رهن' : prop.level > 0 ? `سطح بنا: ${toFa(prop.level)}` : 'آزاد'
      }</small>`;
      if (prop.level > 0) {
        const sb = document.createElement('button');
        sb.className = 'btn btn-sm btn-outline';
        sb.textContent = `فروش بنا (+${toFa(Math.floor(tile.buildCost / 2))})`;
        sb.addEventListener('click', () => {
          Engine.sellBuilding(state, tile.id);
          afterStateChange();
        });
        card.appendChild(sb);
      } else if (!prop.mortgaged) {
        const mb = document.createElement('button');
        mb.className = 'btn btn-sm btn-outline';
        mb.textContent = `رهن (+${toFa(tile.mortgage)})`;
        mb.addEventListener('click', () => {
          Engine.toggleMortgage(state, tile.id);
          afterStateChange();
        });
        card.appendChild(mb);
      }
      grid.appendChild(card);
    }

    wrap.querySelector('#btn-settle-debt').addEventListener('click', () => {
      Engine.settleDebt(state);
      afterStateChange();
    });
    wrap.querySelector('#btn-go-bankrupt').addEventListener('click', () => {
      Engine.declareBankruptcy(state);
      afterStateChange();
    });
    return wrap;
  }

  function openJamPeek(deckType) {
    Engine.peekThreeCards(state, deckType);
    renderActiveModal();
    renderCenter();
    renderPlayers();
  }

  function buildJamPeekModal() {
    const { deckType, cards } = state.peekModal;
    const order = cards.map((c) => c.id);

    const wrap = document.createElement('div');
    const renderList = () => {
      const listEl = wrap.querySelector('#jam-list');
      listEl.innerHTML = '';
      order.forEach((cid, idx) => {
        const c = cards.find((item) => item.id === cid);
        const row = document.createElement('div');
        row.className = 'prop-manage-card';
        row.innerHTML = `<div><strong>${toFa(idx + 1)}. ${c.title}</strong></div><small>${c.text}</small>`;
        const btns = document.createElement('div');
        btns.className = 'modal-actions';
        if (idx > 0) {
          const up = document.createElement('button');
          up.className = 'btn btn-sm btn-outline';
          up.textContent = 'بالاتر ⬆️';
          up.addEventListener('click', () => {
            [order[idx - 1], order[idx]] = [order[idx], order[idx - 1]];
            renderList();
          });
          btns.appendChild(up);
        }
        row.appendChild(btns);
        listEl.appendChild(row);
      });
    };

    wrap.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">🏆 جامِ جَم — چیدمان ۳ کارت بالای ${deckType === 'chance' ? 'پیک سروش' : 'گنج‌نامه'}</div>
      </div>
      <div class="setup-grid" id="jam-list"></div>
      <div class="modal-actions">
        <button class="btn btn-gold" id="btn-confirm-jam">ثبت ترتیب کارت‌ها</button>
      </div>
    `;
    renderList();
    wrap.querySelector('#btn-confirm-jam').addEventListener('click', () => {
      Engine.reorderPeekedCards(state, deckType, order);
      afterStateChange();
    });
    return wrap;
  }

  function openArashFlight() {
    const player = Engine.currentPlayer(state);
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">🏹 تیرِ مرزبان — پرواز با کمان آرش</div>
        <button class="btn btn-sm btn-outline" id="btn-close-arash">بستن</button>
      </div>
      <p>راه شاهی مقصد را برای پرواز مستقیم انتخاب کنید:</p>
      <div class="modal-actions" id="arash-targets"></div>
    `;
    const box = wrap.querySelector('#arash-targets');
    for (const rrId of Engine.RAILROAD_TILES) {
      if (rrId === player.position) continue;
      const b = document.createElement('button');
      b.className = 'btn btn-teal';
      b.textContent = `🐎 ${Data.TILES[rrId].name}`;
      b.addEventListener('click', () => {
        Engine.flyWithArash(state, rrId);
        hideModal();
        afterStateChange();
      });
      box.appendChild(b);
    }
    wrap.querySelector('#btn-close-arash').addEventListener('click', hideModal);
    showModal(wrap);
  }

  function buildSetupModal() {
    const wrap = document.createElement('div');
    const defaults = [
      { name: 'رستم', tokenId: 'gorz', isAI: false },
      { name: 'تهمینه', tokenId: 'simurgh', isAI: true },
      { name: 'کیخسرو', tokenId: 'taj', isAI: true },
      { name: 'آرش', tokenId: 'arash', isAI: true },
      { name: 'کاوه', tokenId: 'kaveh', isAI: true },
      { name: 'سیاوش', tokenId: 'jam', isAI: true }
    ];

    wrap.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">⚙️ آغاز نبرد جدید «مُلکِ جَم»</div>
        <button class="btn btn-sm btn-outline" id="btn-cancel-setup">انصراف</button>
      </div>
      <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center">
        <label>تعداد پهلوانان:
          <select id="setup-count" class="select">
            <option value="2">۲ نفر</option>
            <option value="3">۳ نفر</option>
            <option value="4" selected>۴ نفر</option>
            <option value="5">۵ نفر</option>
            <option value="6">۶ نفر</option>
          </select>
        </label>
        <label>حالت بازی:
          <select id="setup-mode" class="select">
            <option value="advanced" selected>پیشرفته (هفت‌خوان + قدرت مهره‌ها)</option>
            <option value="classic">کلاسیک (مونوپلی استاندارد)</option>
          </select>
        </label>
      </div>
      <div class="setup-grid" id="setup-players"></div>
      <div class="modal-actions">
        <button class="btn btn-gold" id="btn-start-match">🔥 شروع بازی</button>
      </div>
    `;

    const countEl = wrap.querySelector('#setup-count');
    const listEl = wrap.querySelector('#setup-players');

    function renderRows() {
      const n = Number(countEl.value);
      listEl.innerHTML = '';
      for (let i = 0; i < n; i++) {
        const def = defaults[i];
        const row = document.createElement('div');
        row.className = 'setup-row';
        const tokenOptions = Data.TOKENS.map(
          (t) => `<option value="${t.id}" ${t.id === def.tokenId ? 'selected' : ''}>${t.symbol} ${t.name}</option>`
        ).join('');
        row.innerHTML = `
          <input class="input p-name" value="${def.name}" placeholder="نام پهلوان" />
          <select class="select p-token">${tokenOptions}</select>
          <select class="select p-ai">
            <option value="false" ${!def.isAI ? 'selected' : ''}>انسان</option>
            <option value="true" ${def.isAI ? 'selected' : ''}>هوش مصنوعی</option>
          </select>
        `;
        listEl.appendChild(row);
      }
    }

    renderRows();
    countEl.addEventListener('change', renderRows);
    wrap.querySelector('#btn-cancel-setup').addEventListener('click', () => {
      manualModal = null;
      renderActiveModal();
    });
    wrap.querySelector('#btn-start-match').addEventListener('click', () => {
      const rows = listEl.querySelectorAll('.setup-row');
      const players = [];
      const usedTokens = new Set();
      rows.forEach((row, idx) => {
        let tokId = row.querySelector('.p-token').value;
        if (usedTokens.has(tokId)) {
          tokId = Data.TOKENS.find((t) => !usedTokens.has(t.id)).id;
        }
        usedTokens.add(tokId);
        players.push({
          id: `p${idx + 1}`,
          name: row.querySelector('.p-name').value.trim() || `پهلوان ${idx + 1}`,
          tokenId: tokId,
          isAI: row.querySelector('.p-ai').value === 'true'
        });
      });

      clearTimeout(aiTimer);
      manualModal = null;
      state = Engine.createGame({
        mode: wrap.querySelector('#setup-mode').value,
        players
      });
      selectedTileId = 0;
      renderAll();
      scheduleAIIfNeeded();
    });

    return wrap;
  }

  function buildManageModal() {
    const player = Engine.currentPlayer(state);
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">🏰 مدیریت املاک و ساخت‌وساز (${player.name})</div>
        <button class="btn btn-sm btn-outline" id="btn-close-manage">بستن</button>
      </div>
      <p class="muted">کاروانسراهای باقی‌مانده در بانک: ${toFa(state.bankSupply.caravanserais)} | دژهای شاهی: ${toFa(
      state.bankSupply.fortresses
    )}</p>
      <div class="prop-list-grid" id="manage-grid"></div>
    `;
    const grid = wrap.querySelector('#manage-grid');
    let count = 0;

    for (const tile of Data.TILES) {
      const prop = state.properties[tile.id];
      if (!prop || prop.ownerId !== player.id) continue;
      count++;
      const card = document.createElement('div');
      card.className = 'prop-manage-card';
      const groupColor = tile.group ? Data.COLOR_GROUPS[tile.group].color : '#3b4252';
      card.innerHTML = `
        <div style="border-right:4px solid ${groupColor};padding-right:6px">
          <strong>${tile.name}</strong>
          <div class="muted">${
            prop.mortgaged
              ? 'در رهن'
              : prop.level === 5
              ? '🏯 دژِ شاهی'
              : prop.level > 0
              ? `${'🏕️'.repeat(prop.level)} (${toFa(prop.level)} کاروانسرا)`
              : 'زمین بدون بنا'
          }</div>
        </div>
      `;
      const actions = document.createElement('div');
      actions.className = 'modal-actions';

      if (!player.isAI && (state.phase === 'pre_roll' || state.phase === 'post_action')) {
        if (tile.type === 'property') {
          const check = Engine.canBuildOnTile(state, player.id, tile.id);
          const bb = document.createElement('button');
          bb.className = 'btn btn-sm btn-gold';
          bb.textContent = check.ok ? `ساخت (${toFa(check.cost)})` : 'ساخت';
          bb.disabled = !check.ok;
          bb.title = check.ok ? '' : check.reason;
          bb.addEventListener('click', () => {
            Engine.buildOnTile(state, tile.id);
            renderAll();
          });
          actions.appendChild(bb);

          if (prop.level > 0) {
            const sb = document.createElement('button');
            sb.className = 'btn btn-sm btn-outline';
            sb.textContent = 'فروش بنا';
            sb.addEventListener('click', () => {
              Engine.sellBuilding(state, tile.id);
              renderAll();
            });
            actions.appendChild(sb);
          }
        }
        const mb = document.createElement('button');
        mb.className = 'btn btn-sm btn-outline';
        mb.textContent = prop.mortgaged ? 'فک رهن' : 'رهن';
        mb.addEventListener('click', () => {
          Engine.toggleMortgage(state, tile.id);
          renderAll();
        });
        actions.appendChild(mb);
      }
      card.appendChild(actions);
      grid.appendChild(card);
    }

    if (count === 0) {
      grid.innerHTML = '<p class="muted">هنوز سرزمینی در اختیار ندارید.</p>';
    }

    wrap.querySelector('#btn-close-manage').addEventListener('click', () => {
      manualModal = null;
      renderActiveModal();
    });
    return wrap;
  }

  function buildDiplomacyModal() {
    const player = Engine.currentPlayer(state);
    const others = Engine.getActivePlayers(state).filter((p) => p.id !== player.id);

    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">🤝 درفش صلح و معامله (${player.name})</div>
        <button class="btn btn-sm btn-outline" id="btn-close-dip">بستن</button>
      </div>
      <div id="dip-body" class="setup-grid"></div>
    `;
    const body = wrap.querySelector('#dip-body');

    if (others.length === 0 || player.isAI) {
      body.innerHTML = '<p class="muted">در نوبت بازیکن انسانی با حضور رقبا می‌توانید پیمان یا معامله ثبت کنید.</p>';
    } else {
      for (const opp of others) {
        const hasPact = Engine.hasActivePact(state, player.id, opp.id);
        const row = document.createElement('div');
        row.className = 'prop-manage-card';
        row.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center">
            <strong>${getTokenInfo(opp.tokenId).symbol} ${opp.name} (${toFa(opp.money)} زر)</strong>
            <span>${hasPact ? '🤝 هم‌پیمان فعال' : 'بدون پیمان'}</span>
          </div>
        `;
        const actions = document.createElement('div');
        actions.className = 'modal-actions';

        if (state.mode === 'advanced') {
          const pactBtn = document.createElement('button');
          pactBtn.className = hasPact ? 'btn btn-sm btn-crimson' : 'btn btn-sm btn-teal';
          pactBtn.textContent = hasPact ? '💔 شکستن پیمان (۱۰۰ زر جریمه)' : '🤝 بستن پیمان ۳ دوره';
          pactBtn.addEventListener('click', () => {
            if (hasPact) Engine.breakPact(state, player.id, opp.id);
            else Engine.formPact(state, player.id, opp.id);
            renderAll();
          });
          actions.appendChild(pactBtn);
        }
        row.appendChild(actions);
        body.appendChild(row);
      }

      // Quick property/gold trade form
      const myTiles = Data.TILES.filter((t) => state.properties[t.id] && state.properties[t.id].ownerId === player.id && state.properties[t.id].level === 0);
      const tradeBox = document.createElement('div');
      tradeBox.className = 'prop-manage-card';
      tradeBox.innerHTML = `
        <strong>⚖️ مبادلهٔ سرزمین و زر</strong>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <label>طرف معامله:
            <select id="tr-partner" class="select" style="width:100%">
              ${others.map((o) => `<option value="${o.id}">${o.name}</option>`).join('')}
            </select>
          </label>
          <label>مبلغ پیشنهادی شما (زر):
            <input id="tr-offer-gold" type="number" class="input" value="0" min="0" style="width:100%" />
          </label>
          <label>ملک پیشنهادی شما:
            <select id="tr-offer-tile" class="select" style="width:100%">
              <option value="">— هیچ‌کدام —</option>
              ${myTiles.map((t) => `<option value="${t.id}">${t.name}</option>`).join('')}
            </select>
          </label>
          <label>ملک درخواستی از حریف:
            <select id="tr-req-tile" class="select" style="width:100%"></select>
          </label>
        </div>
        <div class="modal-actions">
          <button class="btn btn-sm btn-gold" id="btn-exec-trade">تأیید معامله</button>
        </div>
      `;

      const partnerSel = tradeBox.querySelector('#tr-partner');
      const reqTileSel = tradeBox.querySelector('#tr-req-tile');
      const populateReqTiles = () => {
        const pid = partnerSel.value;
        const oppTiles = Data.TILES.filter(
          (t) => state.properties[t.id] && state.properties[t.id].ownerId === pid && state.properties[t.id].level === 0
        );
        reqTileSel.innerHTML =
          '<option value="">— هیچ‌کدام —</option>' +
          oppTiles.map((t) => `<option value="${t.id}">${t.name}</option>`).join('');
      };
      populateReqTiles();
      partnerSel.addEventListener('change', populateReqTiles);

      tradeBox.querySelector('#btn-exec-trade').addEventListener('click', () => {
        const offerId = tradeBox.querySelector('#tr-offer-tile').value;
        const reqId = reqTileSel.value;
        const gold = Number(tradeBox.querySelector('#tr-offer-gold').value) || 0;
        Engine.executeTrade(state, {
          fromId: player.id,
          toId: partnerSel.value,
          offerMoney: gold,
          requestMoney: 0,
          offerTileIds: offerId ? [Number(offerId)] : [],
          requestTileIds: reqId ? [Number(reqId)] : []
        });
        renderAll();
      });

      body.appendChild(tradeBox);
    }

    wrap.querySelector('#btn-close-dip').addEventListener('click', () => {
      manualModal = null;
      renderActiveModal();
    });
    return wrap;
  }

  function buildRulebookModal() {
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">📖 خلاصهٔ دفترچهٔ رسمی «مُلکِ جَم» (حالت هفت‌خوان)</div>
        <button class="btn btn-sm btn-outline" id="btn-close-rules">بستن</button>
      </div>
      <div class="rulebook-scroll">
        <h3>۱. شرایط پیروزی</h3>
        <ul>
          <li><strong>فَرّهٔ ایزدی (سریع‌ترین راه):</strong> نخستین پهلوانی که <strong>۳ نشان فَرّه</strong> بگیرد (با ساخت دژ شاهی یا فتح خوان هفتم) بی‌درنگ پیروز می‌شود.</li>
          <li><strong>پایان ۱۲ چرخهٔ سپهر کیانی:</strong> پس از دور دوازدهم، ثروت کل (نقد + املاک + ابنیه + ۳۰۰ زر به ازای هر نشان فَرّه) برنده را تعیین می‌کند.</li>
          <li><strong>سلطهٔ کامل:</strong> ورشکستگی تمام رقبای دیگر.</li>
        </ul>
        <h3>۲. مسیر هفت‌خوانِ رستم و دوئل پهلوانی</h3>
        <ul>
          <li>با پیروزی در <strong>دوئل پهلوانی</strong> (روی خانه‌های غیرامن دارای رقیب)، ورود به <strong>بیشهٔ مازندران</strong> یا ساخت نخستین دژ شاهی، در هفت‌خوان بالا می‌روید.</li>
          <li><strong>خوان چهارم:</strong> ۱۰۰ زر + کارت مصونیت از مالیات.</li>
          <li><strong>خوان هفتم:</strong> ۱ نشان فَرّه ایزدی + ۱ کاروانسرای رایگان!</li>
        </ul>
        <h3>۳. قدرت ۸ مهرهٔ شاهنامه‌ای (یک‌بار در هر دور)</h3>
        <ul>
          ${Data.TOKENS.map((t) => `<li><strong>${t.symbol} ${t.name} (${t.powerName}):</strong> ${t.powerDesc}</li>`).join('')}
        </ul>
      </div>
    `;
    wrap.querySelector('#btn-close-rules').addEventListener('click', () => {
      manualModal = null;
      renderActiveModal();
    });
    return wrap;
  }

  function buildVictoryModal() {
    const w = state.winner;
    const winnerPlayer = state.players.find((p) => p.id === w.playerId);
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">👑 پیروزی و تاج‌گذاری در مُلکِ جَم</div>
      </div>
      <div style="text-align:center;padding:10px 0">
        <div style="font-size:44px">${getTokenInfo(winnerPlayer.tokenId).symbol}</div>
        <h2 style="color:#f3d27a;margin:6px 0">${winnerPlayer.name} شهریارِ میدان شد!</h2>
        <p>${w.reason}</p>
      </div>
      <table class="deed-table">
        ${w.standings
          .map(
            (s, i) => `<tr>
              <td>${toFa(i + 1)}. ${getTokenInfo(s.tokenId).symbol} ${s.name}${s.bankrupt ? ' (ورشکست)' : ''}</td>
              <td>فَرّه: ${toFa(s.farrahBadges)} | ثروت کل: ${toFa(s.netWorth)} زر</td>
            </tr>`
          )
          .join('')}
      </table>
      <div class="modal-actions">
        <button class="btn btn-gold" id="btn-play-again">بازی جدید</button>
      </div>
    `;
    wrap.querySelector('#btn-play-again').addEventListener('click', () => {
      manualModal = 'setup';
      renderActiveModal();
    });
    return wrap;
  }

  function afterStateChange() {
    selectedTileId = Engine.currentPlayer(state).position;
    renderAll();
    scheduleAIIfNeeded();
  }

  function scheduleAIIfNeeded() {
    clearTimeout(aiTimer);
    if (!state || state.phase === 'game_over') return;

    const active = Engine.currentPlayer(state);
    const isAuctionAI =
      state.phase === 'auction' &&
      state.auction &&
      state.players.find((p) => p.id === state.auction.eligibleIds[state.auction.turnCursor])?.isAI;

    if (active.isAI || isAuctionAI) {
      aiTimer = setTimeout(() => {
        if (Engine.stepAI(state)) {
          afterStateChange();
        }
      }, 520);
    }
  }

  // Toolbar bindings
  dom.btnNewGame.addEventListener('click', () => {
    manualModal = 'setup';
    renderActiveModal();
  });
  dom.btnManageProps.addEventListener('click', () => {
    manualModal = 'manage';
    renderActiveModal();
  });
  dom.btnDiplomacy.addEventListener('click', () => {
    manualModal = 'diplomacy';
    renderActiveModal();
  });
  dom.btnRulebook.addEventListener('click', () => {
    manualModal = 'rulebook';
    renderActiveModal();
  });

  initDefaultGame();
})();
