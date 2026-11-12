import { describe, expect, it } from 'vitest';
import { GameState, kalah } from '../src';

const state = (pits: number[], stores: [number, number] = [0, 0], toMove: 0 | 1 = 0): GameState => ({
  ...kalah.initialState(),
  pits,
  stores,
  toMove,
});

describe('kalah', () => {
  it('starts with 4 seeds in 12 pits and 6 moves', () => {
    const s = kalah.initialState();
    expect(s.pits).toEqual(Array(12).fill(4));
    expect(kalah.legalMoves(s)).toHaveLength(6);
    expect(kalah.initialState({ seeds: 6 }).pits[0]).toBe(6);
  });

  it('grants an extra turn when the last seed lands in your store', () => {
    // pit 2 has 4 seeds: 3, 4, 5, store
    const { state } = kalah.applyMove(kalah.initialState(), { pit: 2 });
    expect(state.stores[0]).toBe(1);
    expect(state.pits.slice(0, 6)).toEqual([4, 4, 0, 5, 5, 5]);
    expect(state.toMove).toBe(0);
  });

  it('passes the turn otherwise', () => {
    const { state } = kalah.applyMove(kalah.initialState(), { pit: 0 });
    expect(state.toMove).toBe(1);
  });

  it('skips the opponent store', () => {
    // South pit 5 with 9 seeds: store S, pits 6..11, skip store N, pits 0, 1.
    // Pit 1 already holds a seed so the last seed does not trigger a capture.
    const s = state([0, 1, 0, 0, 0, 9, 1, 1, 1, 1, 1, 1]);
    const { state: after } = kalah.applyMove(s, { pit: 5 });
    expect(after.stores).toEqual([1, 0]);
    expect(after.pits).toEqual([1, 2, 0, 0, 0, 0, 2, 2, 2, 2, 2, 2]);
  });

  it('captures from the opposite pit when landing in an own empty pit', () => {
    // South pit 0 (1 seed) -> pit 1 empty; opposite of 1 is 10 with 5 seeds.
    const s = state([1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 5, 1]);
    const { state: after, events } = kalah.applyMove(s, { pit: 0 });
    expect(after.pits[1]).toBe(0);
    expect(after.pits[10]).toBe(0);
    expect(after.stores[0]).toBe(6);
    expect(events.filter((e) => e.type === 'capture')).toHaveLength(2);
  });

  it('does not capture against an empty opposite pit by default', () => {
    const s = state([1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 1]);
    const { state: after } = kalah.applyMove(s, { pit: 0 });
    expect(after.pits[1]).toBe(1);
    expect(after.stores[0]).toBe(0);
  });

  it('ends the game when a side is empty and sweeps remaining seeds', () => {
    const s = state([0, 0, 0, 0, 0, 1, 2, 0, 0, 0, 0, 3], [20, 22]);
    const { state: after, events } = kalah.applyMove(s, { pit: 5 });
    expect(after.winner).toBe(1);
    expect(after.stores).toEqual([21, 27]);
    expect(events.at(-1)).toEqual({ type: 'end', winner: 1 });
    expect(kalah.legalMoves(after)).toEqual([]);
  });
});
