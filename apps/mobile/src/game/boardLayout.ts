import type { VariantInfo } from './variants';

/** How a board's pits are arranged on screen (the classic horizontal view). */
export interface BoardLayout {
  /** Pit indices, row by row as drawn (top to bottom, left to right). */
  grid: number[][];
  /** Store drawn on the left and on the right. */
  firstStore: 0 | 1;
  lastStore: 0 | 1;
  /** Bao: draw the groove between the two players' halves before this row. */
  divider: number | null;
}

/** North at the top and the viewer at the bottom; `flip` turns it 180° for a North viewer. */
export function boardLayout(info: VariantInfo, flip: boolean): BoardLayout {
  const grid = flip ? info.rows.map((r) => r.slice().reverse()).reverse() : info.rows;
  return {
    grid,
    // North's store on the left, South's on the right (swapped when flipped).
    firstStore: flip ? 0 : 1,
    lastStore: flip ? 1 : 0,
    divider: info.id.startsWith('bao') ? 2 : null,
  };
}

export const BOARD_PADDING = 10;
const MAX_BOARD = 760;
const MAX_PIT = 76;
/** Pit size that fits the (horizontal) board into a box; height is optional. */
export function pitSizeFor(info: VariantInfo, width: number, height = Infinity): number {
  const cols = info.rows[0]!.length + (info.stores ? 2 : 0);
  const rows = info.rows.length;
  const frame = BOARD_PADDING * 2 + 6; // padding + border
  const across = Math.min(width, MAX_BOARD) - frame - (info.stores ? 8 : 0);
  const down = height - frame - (info.id.startsWith('bao') ? 11 : 0); // Bao groove
  return Math.max(16, Math.floor(Math.min(across / cols, down / rows, MAX_PIT)));
}

/** Outer size of the drawn board (pits, stores, Bao groove, padding and border). */
export function boardDimensions(info: VariantInfo, size: number): { width: number; height: number } {
  const frame = BOARD_PADDING * 2 + 6;
  const cols = info.rows[0]!.length;
  const groove = info.id.startsWith('bao') ? 11 : 0;
  return {
    width: cols * size + (info.stores ? 2 * (size + 4) : 0) + frame,
    height: info.rows.length * size + groove + frame,
  };
}

/** Bao: extra height of the groove between the halves (border + margins). */
export const GROOVE = 11;

/**
 * Centre of a pit, or of a player's store, on the drawn board: measured from the inside of
 * its border, which is where absolutely positioned children (the sowing hand) start.
 */
export function pitCenter(
  info: VariantInfo,
  layout: BoardLayout,
  size: number,
  target: { pit: number } | { store: 0 | 1 },
): { x: number; y: number } | null {
  const storeW = info.stores ? size + 4 : 0;
  const cols = info.rows[0]!.length;
  if ('store' in target) {
    if (!info.stores) return null;
    const height = layout.grid.length * size + (layout.divider !== null ? GROOVE : 0);
    const x =
      target.store === layout.firstStore
        ? BOARD_PADDING + 2 + size / 2
        : BOARD_PADDING + storeW + cols * size + 2 + size / 2;
    return { x, y: BOARD_PADDING + height / 2 };
  }
  for (let r = 0; r < layout.grid.length; r++) {
    const c = layout.grid[r]!.indexOf(target.pit);
    if (c < 0) continue;
    const groove = layout.divider !== null && r >= layout.divider ? GROOVE : 0;
    return { x: BOARD_PADDING + storeW + c * size + size / 2, y: BOARD_PADDING + r * size + groove + size / 2 };
  }
  return null;
}
