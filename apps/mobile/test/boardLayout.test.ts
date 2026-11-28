import { baoBoard } from '@bao/engine';
import { describe, expect, it } from 'vitest';
import {
  BOARD_PADDING,
  boardDimensions,
  boardLayout,
  GROOVE,
  pitCenter,
  pitSizeFor,
} from '../src/game/boardLayout';
import type { VariantInfo } from '../src/game/variants';

const range = (a: number, b: number) => Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => a + (a <= b ? i : -i));
const kalah: VariantInfo = { id: 'kalah', title: 'Kalah', rows: [range(11, 6), range(0, 5)], stores: true };
const baoRow = (y: number) => range(0, 7).map((x) => baoBoard.pitIndex(x, y));
const bao: VariantInfo = { id: 'bao-kujifunza', title: 'Bao', rows: [baoRow(3), baoRow(2), baoRow(1), baoRow(0)], stores: false };

describe('board layout', () => {
  it('draws North at the top and the viewer at the bottom', () => {
    const l = boardLayout(kalah, false);
    expect(l.grid).toEqual(kalah.rows);
    expect([l.firstStore, l.lastStore]).toEqual([1, 0]); // North store left, South store right
  });

  it('turns 180° for a North viewer', () => {
    const l = boardLayout(bao, true);
    expect(l.grid.at(-1)!.every((p) => baoBoard.baoOwner(p) === 1)).toBe(true);
    expect(l.grid[0]![0]).toBe(baoBoard.pitIndex(7, 0));
    expect([boardLayout(kalah, true).firstStore, boardLayout(kalah, true).lastStore]).toEqual([0, 1]);
    expect(l.divider).toBe(2);
  });
});

describe('board sizing', () => {
  it('is limited by width on a portrait phone (Bao gets small pits)', () => {
    expect(pitSizeFor(bao, 390 - 32)).toBe(41);
  });

  it('gets much bigger pits when the game is turned sideways', () => {
    // A 390×780 phone turned: the board gets most of the 780 width, 390 minus labels tall.
    expect(pitSizeFor(bao, 780 - 190 - 36, 390 - 52 - 24)).toBeGreaterThanOrEqual(65);
  });

  it('reports the drawn size so a turned diagram can reserve the right space', () => {
    const d = boardDimensions(bao, 50);
    expect(d).toEqual({ width: 8 * 50 + 26, height: 4 * 50 + 11 + 26 });
    expect(boardDimensions(kalah, 50).width).toBe(6 * 50 + 2 * 54 + 26);
  });
});

describe('pitCenter', () => {
  it('finds pits and stores where the board draws them', () => {
    const k = boardLayout(kalah, false);
    // The first pit drawn on the top row sits right after the left store.
    expect(pitCenter(kalah, k, 40, { pit: k.grid[0]![0]! })).toEqual({ x: BOARD_PADDING + 44 + 20, y: BOARD_PADDING + 20 });
    expect(pitCenter(kalah, k, 40, { store: k.firstStore })).toEqual({ x: BOARD_PADDING + 22, y: BOARD_PADDING + 40 });
    const b = boardLayout(bao, false);
    // Rows below the groove are pushed down by it.
    expect(pitCenter(bao, b, 50, { pit: b.grid[2]![3]! })).toEqual({ x: BOARD_PADDING + 175, y: BOARD_PADDING + 125 + GROOVE });
    expect(pitCenter(bao, b, 50, { store: 0 })).toBeNull();
  });
});
