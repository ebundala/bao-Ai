import { baoBoard, Move, VariantId } from '@bao/engine';

export interface VariantInfo {
  id: VariantId;
  title: string;
  origin: string;
  blurb: string;
  /** Pit indices per on-screen row, top to bottom (North at the top). */
  rows: number[][];
  /** Show a store at each end (Kalah/Oware captures). */
  stores: boolean;
}

const range = (from: number, to: number) => {
  const step = from <= to ? 1 : -1;
  return Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => from + i * step);
};
const baoRow = (y: number) => range(0, 7).map((x) => baoBoard.pitIndex(x, y));

export const VARIANTS: VariantInfo[] = [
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

/** Short label for a Bao move option: which way the first seed travels on screen. */
export function moveLabel(move: Move, owner: 0 | 1): string {
  const parts: string[] = [];
  if (move.dir) {
    const { pitX, pitY, ringToPit, pitToRing } = baoBoard;
    const next = ringToPit(owner, pitToRing(move.pit) + move.dir);
    const dx = pitX(next) - pitX(move.pit);
    const dy = pitY(next) - pitY(move.pit);
    // Higher y is drawn nearer the top of the screen.
    parts.push(`Sow ${dx > 0 ? '→' : dx < 0 ? '←' : dy > 0 ? '↑' : '↓'}`);
  }
  if (move.kichwa) parts.push(move.kichwa === 'L' ? 'capture sown from the left' : 'capture sown from the right');
  return parts.join(', ');
}
