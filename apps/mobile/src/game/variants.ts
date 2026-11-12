import { baoBoard, GameState, Move, nyumbaWorks, VariantId } from '@bao/engine';

export interface VariantInfo {
  id: VariantId;
  title: string;
  origin: string;
  blurb: string;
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
    origin: 'Tanzania · Kenya',
    blurb: 'The master’s game. Namua from the store, then mtaji. Guard your nyumba.',
    rows: [baoRow(3), baoRow(2), baoRow(1), baoRow(0)],
    stores: false,
    stock: true,
  },
  {
    id: 'bao-kujifunza',
    title: 'Bao la Kujifunza',
    origin: 'East Africa',
    blurb: 'Learner’s Bao. Four rows, capture-or-relay sowing.',
    rows: [baoRow(3), baoRow(2), baoRow(1), baoRow(0)],
    stores: false,
  },
  {
    id: 'kalah',
    title: 'Kalah',
    origin: 'Worldwide',
    blurb: 'The classic. Land in your store to go again.',
    rows: [range(11, 6), range(0, 5)],
    stores: true,
  },
  {
    id: 'oware',
    title: 'Oware',
    origin: 'West Africa',
    blurb: 'Capture 2s and 3s. Never starve your opponent.',
    rows: [range(11, 6), range(0, 5)],
    stores: true,
  },
];

export const variantInfo = (id: VariantId) => VARIANTS.find((v) => v.id === id)!;

/** Short label for a Bao move option, e.g. "Sow →" or "Capture, safari". */
export function moveLabel(move: Move, state: GameState, flip = false): string {
  const parts: string[] = [];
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
    const arrow = dx > 0 ? '→' : dx < 0 ? '←' : dy > 0 ? '↑' : '↓';
    const tax = namua && move.pit === nyumbaPit(me) && nyumbaWorks(state, me);
    parts.push(tax ? `Tax nyumba, sow ${arrow}` : `Sow ${arrow}`);
  } else {
    parts.push('Capture');
  }
  if (move.kichwa) {
    const left = (move.kichwa === 'L') !== flip;
    parts.push(left ? 'sow from the left' : 'sow from the right');
  }
  if (move.safari) parts.push('safari');
  return parts.join(', ');
}
