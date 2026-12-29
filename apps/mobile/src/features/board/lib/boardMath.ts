export interface GridCoord {
  row: number; // 0..10
  col: number; // 0..10
}

export const BOARD_GRID_SIZE = 11;
export const MIN_BOARD_ZOOM = 1;
export const MAX_BOARD_ZOOM = 2.6;

/**
 * Maps a Monopoly/Molk-e-Jam tile index (0..39) to its 11x11 perimeter cell.
 * Tile 0 (Nowruz) sits at bottom-right; progression runs clockwise around the board.
 */
export function getTileGridCoord(tileId: number): GridCoord {
  const idx = ((Math.trunc(tileId) % 40) + 40) % 40;
  if (idx <= 10) return { row: 10, col: 10 - idx };
  if (idx <= 20) return { row: 20 - idx, col: 0 };
  if (idx <= 30) return { row: 0, col: idx - 20 };
  return { row: idx - 30, col: 10 };
}

export function clampBoardZoom(scale: number): number {
  if (!Number.isFinite(scale)) return MIN_BOARD_ZOOM;
  return Math.max(MIN_BOARD_ZOOM, Math.min(MAX_BOARD_ZOOM, scale));
}

export function computeFocusOffset(
  tileId: number,
  boardPixelSize: number,
  scale: number
): { x: number; y: number } {
  const coord = getTileGridCoord(tileId);
  const cell = boardPixelSize / BOARD_GRID_SIZE;
  const centerX = boardPixelSize / 2;
  const centerY = boardPixelSize / 2;
  const tileCenterX = (coord.col + 0.5) * cell;
  const tileCenterY = (coord.row + 0.5) * cell;
  const clampedScale = clampBoardZoom(scale);

  return {
    x: (centerX - tileCenterX) * clampedScale,
    y: (centerY - tileCenterY) * clampedScale
  };
}
