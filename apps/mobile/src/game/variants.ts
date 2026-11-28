import { baoBoard, GameState, Move, nyumbaWorks, VariantId } from '@bao/engine';
import { StringKey, t } from '@/i18n';

export interface VariantInfo {
  id: VariantId;
  /** Proper names, not translated. */
  title: string;
  /** Pit indices per on-screen row, top to bottom (North at the top). */
  rows: number[][];
  /** Show a store at each end (Kalah/Oware captures). */
  stores: boolean;
  /** Seeds still in hand off-board (Bao la Kiswahili namua stock). */
  stock?: boolean;
}

const range = (from: number, to: number) => {
  const step = from <= to ? 1 : -1;
  return Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => from + i * step);
};
const baoRow = (y: number) => range(0, 7).map((x) => baoBoard.pitIndex(x, y));

export const VARIANTS: VariantInfo[] = [
  {
    id: 'bao-kiswahili',
    title: 'Bao la Kiswahili',
    rows: [baoRow(3), baoRow(2), baoRow(1), baoRow(0)],
    stores: false,
    stock: true,
  },
  {
    id: 'bao-kujifunza',
    title: 'Bao la Kujifunza',
    rows: [baoRow(3), baoRow(2), baoRow(1), baoRow(0)],
    stores: false,
  },
  {
    id: 'kalah',
    title: 'Kalah',
    rows: [range(11, 6), range(0, 5)],
    stores: true,
  },
  {
    id: 'oware',
    title: 'Oware',
    rows: [range(11, 6), range(0, 5)],
    stores: true,
  },
];

export const variantInfo = (id: VariantId) => VARIANTS.find((v) => v.id === id)!;
export const variantOrigin = (id: VariantId) => t(`variant.${id}.origin` as StringKey);
export const variantBlurb = (id: VariantId) => t(`variant.${id}.blurb` as StringKey);

/**
 * A Bao move option split for display: the direction as an arrow (drawn large on the
 * button), and the words, e.g. { arrow: '→', text: 'Sow' } or { arrow: '◀', text: 'Capture,
 * sow from the left' }. `flip` says the board is drawn turned 180°, so arrows match what the
 * player sees.
 */
export function moveParts(move: Move, state: GameState, flip = false): { arrow: string | null; text: string } {
  const parts: string[] = [];
  let arrow: string | null = null;
  const me = state.toMove;
  const namua = state.variant === 'bao-kiswahili' && state.stores[me] > 0;
  if (move.dir) {
    const { pitX, pitY, ringToPit, pitToRing, nyumbaPit } = baoBoard;
    const next = ringToPit(me, pitToRing(move.pit) + move.dir);
    // A flipped board mirrors both axes on screen.
    const sign = flip ? -1 : 1;
    const dx = sign * (pitX(next) - pitX(move.pit));
    const dy = sign * (pitY(next) - pitY(move.pit));
    // Higher y is drawn nearer the top of the screen.
    arrow = dx > 0 ? '→' : dx < 0 ? '←' : dy > 0 ? '↑' : '↓';
    const tax = namua && move.pit === nyumbaPit(me) && nyumbaWorks(state, me);
    parts.push(t(tax ? 'move.tax' : 'move.sow', { arrow: '' }).trim());
  } else {
    parts.push(t('move.capture'));
  }
  if (move.kichwa) {
    const left = (move.kichwa === 'L') !== flip;
    parts.push(t(left ? 'move.fromLeft' : 'move.fromRight'));
    // A capture is sown from one end of the front row: point at that end.
    arrow ??= left ? '◀' : '▶';
  }
  if (move.safari) parts.push(t('move.safari'));
  return { arrow, text: parts.join(', ') };
}

/** The whole option as one line, e.g. "Sow →" (for screen readers). */
export function moveLabel(move: Move, state: GameState, flip = false): string {
  const { arrow, text } = moveParts(move, state, flip);
  return arrow && move.dir ? `${text} ${arrow}` : text;
}
