import type { GamePhase, LogEntry, TurnTimerEvent } from '@molk/contracts';
import type { TileDef } from '@molk/game-data';

export const BOARD_GRID_SIZE = 11;
export const CANONICAL_TILE_COUNT = 40;
export const SAFE_ZONE_TILE_IDS = [0, 10, 20] as const;

export type BoardEdge = 'bottom' | 'left' | 'top' | 'right';

export interface TileGridPosition {
  row: number;
  col: number;
  isCorner: boolean;
  edge: BoardEdge;
}

export function getTileGridPos(tileId: number): TileGridPosition {
  const normalized = ((tileId % CANONICAL_TILE_COUNT) + CANONICAL_TILE_COUNT) % CANONICAL_TILE_COUNT;
  if (normalized >= 0 && normalized <= 10) {
    // Bottom row: 0 (درگاهِ نوروز) at bottom-right (11,11) -> 10 (چاهِ بیژن) at bottom-left (11,1)
    return {
      row: BOARD_GRID_SIZE,
      col: BOARD_GRID_SIZE - normalized,
      isCorner: normalized === 0 || normalized === 10,
      edge: 'bottom'
    };
  }
  if (normalized >= 11 && normalized <= 19) {
    // Left column: 11 at (10,1) -> 19 at (2,1)
    return {
      row: BOARD_GRID_SIZE - (normalized - 10),
      col: 1,
      isCorner: false,
      edge: 'left'
    };
  }
  if (normalized >= 20 && normalized <= 30) {
    // Top row: 20 (خوانِ رستم) at top-left (1,1) -> 30 (زندان دیوان) at top-right (1,11)
    return {
      row: 1,
      col: normalized - 19,
      isCorner: normalized === 20 || normalized === 30,
      edge: 'top'
    };
  }
  // Right column: 31 at (2,11) -> 39 (تختِ جمشید) at (10,11)
  return {
    row: normalized - 29,
    col: BOARD_GRID_SIZE,
    isCorner: false,
    edge: 'right'
  };
}

export interface DeedRentRow {
  label: string;
  valueText: string;
  level?: number;
}

export interface DeedRentSchedule {
  kind: 'property' | 'railroad' | 'utility' | 'special';
  isSafeZone: boolean;
  rows: DeedRentRow[];
  price: number | null;
  buildCost: number | null;
  mortgage: number | null;
  unmortgageStandard: number | null;
  unmortgageTahmineh: number | null;
}

export function getDeedRentSchedule(tile: TileDef): DeedRentSchedule {
  const isSafeZone = (SAFE_ZONE_TILE_IDS as readonly number[]).includes(tile.id);
  const price = tile.price ?? null;
  const buildCost = tile.buildCost ?? null;
  const mortgage = tile.mortgage ?? null;
  const unmortgageStandard = mortgage !== null ? Math.ceil(mortgage * 1.1) : null;
  const unmortgageTahmineh = mortgage;

  if (tile.type === 'property' && tile.rents && tile.rents.length >= 6) {
    return {
      kind: 'property',
      isSafeZone,
      price,
      buildCost,
      mortgage,
      unmortgageStandard,
      unmortgageTahmineh,
      rows: [
        { label: 'راهداری پایه', valueText: `${tile.rents[0]} زر`, level: 0 },
        { label: 'اقلیم کامل (۲×)', valueText: `${tile.rents[0] * 2} زر` },
        { label: '۱ کاروانسرا', valueText: `${tile.rents[1]} زر`, level: 1 },
        { label: '۲ کاروانسرا', valueText: `${tile.rents[2]} زر`, level: 2 },
        { label: '۳ کاروانسرا', valueText: `${tile.rents[3]} زر`, level: 3 },
        { label: '۴ کاروانسرا', valueText: `${tile.rents[4]} زر`, level: 4 },
        { label: 'دژِ شاهی', valueText: `${tile.rents[5]} زر`, level: 5 }
      ]
    };
  }

  if (tile.type === 'railroad') {
    return {
      kind: 'railroad',
      isSafeZone,
      price,
      buildCost: null,
      mortgage,
      unmortgageStandard,
      unmortgageTahmineh,
      rows: [
        { label: '۱ راهِ شاهی', valueText: '25 زر' },
        { label: '۲ راهِ شاهی', valueText: '50 زر' },
        { label: '۳ راهِ شاهی', valueText: '100 زر' },
        { label: '۴ راهِ شاهی', valueText: '200 زر' }
      ]
    };
  }

  if (tile.type === 'utility') {
    return {
      kind: 'utility',
      isSafeZone,
      price,
      buildCost: null,
      mortgage,
      unmortgageStandard,
      unmortgageTahmineh,
      rows: [
        { label: '۱ منبعِ ایزدی', valueText: '۴× مجموع تاس' },
        { label: '۲ منبعِ ایزدی', valueText: '۱۰× مجموع تاس' }
      ]
    };
  }

  return {
    kind: 'special',
    isSafeZone,
    price: tile.amount ?? price,
    buildCost: null,
    mortgage: null,
    unmortgageStandard: null,
    unmortgageTahmineh: null,
    rows: []
  };
}

export const SUB_DECISION_PHASES: ReadonlySet<GamePhase> = new Set<GamePhase>([
  'auction',
  'duel_offer',
  'duel_resolve',
  'rent_decision',
  'card_drawn'
]);

export interface TurnCountdownView {
  totalSeconds: number;
  remainingSeconds: number;
  ratio: number;
  isSubDecision: boolean;
}

export function computeTurnCountdown(
  phase: GamePhase,
  turnTimer: TurnTimerEvent | null | undefined,
  nowMs: number,
  localPhaseStartMs: number
): TurnCountdownView {
  if (phase === 'game_over') {
    return { totalSeconds: 35, remainingSeconds: 0, ratio: 0, isSubDecision: false };
  }
  if (turnTimer) {
    const endsAt = Date.parse(turnTimer.endsAtUtc);
    const total = Math.max(1, turnTimer.durationSeconds);
    const remMs = Math.max(0, endsAt - nowMs);
    return {
      totalSeconds: total,
      remainingSeconds: Math.ceil(remMs / 1000),
      ratio: Math.max(0, Math.min(1, remMs / (total * 1000))),
      isSubDecision: turnTimer.isSubDecision
    };
  }
  const isSubDecision = SUB_DECISION_PHASES.has(phase);
  const totalSeconds = isSubDecision ? 15 : 35;
  const remMs = Math.max(0, localPhaseStartMs + totalSeconds * 1000 - nowMs);
  return {
    totalSeconds,
    remainingSeconds: Math.ceil(remMs / 1000),
    ratio: Math.max(0, Math.min(1, remMs / (totalSeconds * 1000))),
    isSubDecision
  };
}

export type BattleLogFilter = 'all' | 'combat' | 'economy' | 'alerts';

export function filterBattleLogs(logs: readonly LogEntry[], filter: BattleLogFilter): LogEntry[] {
  if (filter === 'all') return [...logs];
  if (filter === 'combat') {
    return logs.filter((l) => l.type === 'epic' || l.type === 'victory');
  }
  if (filter === 'economy') {
    return logs.filter((l) => l.type === 'good' || l.type === 'info');
  }
  return logs.filter((l) => l.type === 'warn' || l.type === 'danger');
}
