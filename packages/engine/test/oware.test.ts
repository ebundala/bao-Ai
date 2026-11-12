import { describe, expect, it } from 'vitest';
import { GameState, oware } from '../src';

const state = (pits: number[], stores: [number, number] = [0, 0], toMove: 0 | 1 = 0): GameState => ({
  ...oware.initialState(),
  pits,
  stores,
  toMove,
});

describe('oware', () => {
  it('starts with 48 seeds', () => {
    expect(oware.initialState().pits).toEqual(Array(12).fill(4));
  });

  it('captures a run of 2s and 3s backwards on the opponent side', () => {
    // South pit 5 has 3 seeds -> 6, 7, 8. Pits 6..8 become 2, 3, 2.
    const s = state([4, 4, 4, 4, 4, 3, 1, 2, 1, 4, 4, 4], [0, 0]);
    const { state: after } = oware.applyMove(s, { pit: 5 });
    expect(after.stores[0]).toBe(7);
    expect(after.pits.slice(6, 9)).toEqual([0, 0, 0]);
    expect(after.toMove).toBe(1);
  });

  it('stops the capture run at a pit that is not 2 or 3', () => {
    const s = state([4, 4, 4, 4, 4, 3, 1, 5, 1, 4, 4, 4]);
    const { state: after } = oware.applyMove(s, { pit: 5 });
    // 6 -> 2? no: run goes backwards from pit 8 (2), then pit 7 (6) stops.
    expect(after.pits.slice(6, 9)).toEqual([2, 6, 0]);
    expect(after.stores[0]).toBe(2);
  });

  it('does not capture own pits', () => {
    const s = state([1, 1, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]);
    const { state: after } = oware.applyMove(s, { pit: 0 });
    expect(after.pits[1]).toBe(2);
    expect(after.stores[0]).toBe(0);
  });

  it('forbids grand slam captures (move allowed, nothing captured)', () => {
    // North has only pits 6 and 7 with 1 seed each; South pit 4 with 3 seeds -> 5, 6, 7.
    const s = state([5, 5, 5, 5, 3, 0, 1, 1, 0, 0, 0, 0], [10, 12]);
    const { state: after } = oware.applyMove(s, { pit: 4 });
    expect(after.pits.slice(6, 8)).toEqual([2, 2]);
    expect(after.stores).toEqual([10, 12]);
  });

  it('skips the origin pit when sowing 12 or more seeds', () => {
    const s = state([12, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
    const { state: after } = oware.applyMove(s, { pit: 0 });
    expect(after.pits[0]).toBe(0);
    expect(after.pits[1]).toBe(3);
  });

  it('forces a move that feeds an empty opponent', () => {
    // Pit 0 (3 seeds) stays home; pit 4 (2 seeds) reaches North.
    const s = state([3, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0], [19, 24]);
    expect(oware.legalMoves(s)).toEqual([{ pit: 4 }]);
  });

  it('ends the game when the opponent cannot be fed; mover keeps own seeds', () => {
    // South sows its last seed into North; North then cannot reach South.
    const s = state([0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0], [22, 24], 0);
    const { state: after } = oware.applyMove(s, { pit: 5 });
    // South now empty; North pit 6 has 2 seeds -> 7, 8: cannot reach South, game over.
    expect(after.winner).toBe(1);
    expect(after.stores).toEqual([22, 26]);
  });

  it('ends at 25 seeds', () => {
    const s = state([4, 4, 4, 4, 4, 1, 1, 0, 0, 0, 0, 0], [0, 0]);
    s.stores = [24, 1];
    s.pits = [0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1, 20];
    const { state: after } = oware.applyMove(s, { pit: 5 });
    expect(after.stores[0]).toBe(26);
    expect(after.winner).toBe(0);
  });
});
