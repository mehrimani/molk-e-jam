import test from 'node:test';
import assert from 'node:assert/strict';
import { TILES } from '@molk/game-data';
import type { LogEntry, TurnTimerEvent } from '@molk/contracts';
import {
  BOARD_GRID_SIZE,
  CANONICAL_TILE_COUNT,
  SAFE_ZONE_TILE_IDS,
  computeTurnCountdown,
  filterBattleLogs,
  getDeedRentSchedule,
  getTileGridPos
} from '../src/features/board/lib/boardLayout.ts';

test('Canonical 40-tile 11x11 perimeter coordinate mapping has 40 unique perimeter cells and exact corners', () => {
  assert.equal(BOARD_GRID_SIZE, 11);
  assert.equal(CANONICAL_TILE_COUNT, 40);
  assert.equal(TILES.length, CANONICAL_TILE_COUNT);

  const seen = new Set<string>();
  for (let id = 0; id < CANONICAL_TILE_COUNT; id += 1) {
    const pos = getTileGridPos(id);
    assert.ok(pos.row >= 1 && pos.row <= 11, `tile ${id} row out of bounds: ${pos.row}`);
    assert.ok(pos.col >= 1 && pos.col <= 11, `tile ${id} col out of bounds: ${pos.col}`);

    const onPerimeter = pos.row === 1 || pos.row === 11 || pos.col === 1 || pos.col === 11;
    assert.equal(onPerimeter, true, `tile ${id} must lie on the 11x11 perimeter`);

    const key = `${pos.row}:${pos.col}`;
    assert.equal(seen.has(key), false, `duplicate cell ${key} for tile ${id}`);
    seen.add(key);
  }
  assert.equal(seen.size, 40);

  // Exact 4 canonical corners
  assert.deepEqual(getTileGridPos(0), { row: 11, col: 11, isCorner: true, edge: 'bottom' });
  assert.deepEqual(getTileGridPos(10), { row: 11, col: 1, isCorner: true, edge: 'bottom' });
  assert.deepEqual(getTileGridPos(20), { row: 1, col: 1, isCorner: true, edge: 'top' });
  assert.deepEqual(getTileGridPos(30), { row: 1, col: 11, isCorner: true, edge: 'top' });

  // Representative edge tiles
  assert.deepEqual(getTileGridPos(1), { row: 11, col: 10, isCorner: false, edge: 'bottom' });
  assert.deepEqual(getTileGridPos(11), { row: 10, col: 1, isCorner: false, edge: 'left' });
  assert.deepEqual(getTileGridPos(21), { row: 1, col: 2, isCorner: false, edge: 'top' });
  assert.deepEqual(getTileGridPos(39), { row: 10, col: 11, isCorner: false, edge: 'right' });
});

test('Deed rent schedule builds complete Persian rent table for property, railroad, utility, and safe zones', () => {
  // Property: تختِ جمشید (id 39)
  const persepolis = TILES[39];
  const propSchedule = getDeedRentSchedule(persepolis);
  assert.equal(propSchedule.kind, 'property');
  assert.equal(propSchedule.rows.length, 7); // base, monopoly 2x, 1..4 کاروانسرا, دژ شاهی
  assert.equal(propSchedule.rows[0].label, 'راهداری پایه');
  assert.equal(propSchedule.rows[0].valueText, `${persepolis.rents![0]} زر`);
  assert.equal(propSchedule.rows[1].label, 'اقلیم کامل (۲×)');
  assert.equal(propSchedule.rows[1].valueText, `${persepolis.rents![0] * 2} زر`);
  assert.equal(propSchedule.rows[5].label, '۴ کاروانسرا');
  assert.equal(propSchedule.rows[6].label, 'دژِ شاهی');
  assert.equal(propSchedule.rows[6].level, 5);
  assert.equal(propSchedule.buildCost, persepolis.buildCost);
  assert.equal(propSchedule.mortgage, persepolis.mortgage);
  assert.equal(propSchedule.unmortgageStandard, Math.ceil((persepolis.mortgage || 0) * 1.1));

  // Railroad: چاپارخانهٔ بلخ (id 5)
  const rrSchedule = getDeedRentSchedule(TILES[5]);
  assert.equal(rrSchedule.kind, 'railroad');
  assert.equal(rrSchedule.rows.length, 4);
  assert.equal(rrSchedule.rows[3].valueText, '200 زر');

  // Utility: کاریزِ آناهیتا (id 12)
  const utilSchedule = getDeedRentSchedule(TILES[12]);
  assert.equal(utilSchedule.kind, 'utility');
  assert.equal(utilSchedule.rows.length, 2);

  // Safe zones: درگاهِ نوروز (0), چاهِ بیژن (10), خوانِ رستم (20)
  assert.deepEqual([...SAFE_ZONE_TILE_IDS], [0, 10, 20]);
  assert.equal(getDeedRentSchedule(TILES[0]).isSafeZone, true);
  assert.equal(getDeedRentSchedule(TILES[20]).isSafeZone, true);
  assert.equal(getDeedRentSchedule(TILES[39]).isSafeZone, false);
});

test('Turn countdown respects server TurnTimerEvent and 15s sub-decision / 35s main defaults', () => {
  const now = Date.parse('2026-06-01T12:00:05.000Z');
  const serverAuctionTimer: TurnTimerEvent = {
    matchId: 'm1',
    roomCode: 'ABCD',
    playerId: 'p1',
    phase: 'auction',
    isSubDecision: true,
    durationSeconds: 15,
    startedAtUtc: '2026-06-01T12:00:00.000Z',
    endsAtUtc: '2026-06-01T12:00:15.000Z'
  };

  const online = computeTurnCountdown('auction', serverAuctionTimer, now, now);
  assert.equal(online.totalSeconds, 15);
  assert.equal(online.remainingSeconds, 10);
  assert.equal(online.isSubDecision, true);
  assert.ok(online.ratio > 0.65 && online.ratio < 0.68);

  const localDuel = computeTurnCountdown('duel_resolve', null, now, now - 4000);
  assert.equal(localDuel.totalSeconds, 15);
  assert.equal(localDuel.remainingSeconds, 11);
  assert.equal(localDuel.isSubDecision, true);

  const localMain = computeTurnCountdown('pre_roll', null, now, now - 5000);
  assert.equal(localMain.totalSeconds, 35);
  assert.equal(localMain.remainingSeconds, 30);
  assert.equal(localMain.isSubDecision, false);

  const ended = computeTurnCountdown('game_over', serverAuctionTimer, now, now);
  assert.equal(ended.remainingSeconds, 0);
  assert.equal(ended.ratio, 0);
});

test('Battle log filter categorizes combat, economy, and alert entries cleanly', () => {
  const logs: LogEntry[] = [
    { id: 1, cycle: 1, text: 'پرتاب تاس ۶ و ۴', type: 'info' },
    { id: 2, cycle: 1, text: 'خرید زابلستان', type: 'good' },
    { id: 3, cycle: 1, text: 'رَزمِ پهلوانی!', type: 'epic' },
    { id: 4, cycle: 2, text: 'پرداخت راهداری', type: 'warn' },
    { id: 5, cycle: 2, text: 'شکستن درفش صلح', type: 'danger' },
    { id: 6, cycle: 3, text: 'پیروزی فَرّهٔ ایزدی', type: 'victory' }
  ];

  assert.equal(filterBattleLogs(logs, 'all').length, 6);
  assert.deepEqual(filterBattleLogs(logs, 'combat').map((l) => l.id), [3, 6]);
  assert.deepEqual(filterBattleLogs(logs, 'economy').map((l) => l.id), [1, 2]);
  assert.deepEqual(filterBattleLogs(logs, 'alerts').map((l) => l.id), [4, 5]);
});
