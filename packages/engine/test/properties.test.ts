import { describe, expect, it } from 'vitest';
import { GameState, getVariant, Variant, VariantId } from '../src';

/** Small deterministic PRNG so failures are reproducible. */
export function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

const total = (s: GameState) => s.pits.reduce((a, b) => a + b, 0) + s.stores[0] + s.stores[1];

function playout(v: Variant<any>, seed: number, maxPly = 1000) {
  const rand = rng(seed);
  let s = v.initialState();
  const seeds = total(s);
  while (s.winner === null && s.ply < maxPly) {
    const moves = v.legalMoves(s);
    expect(moves.length, `stuck at ply ${s.ply}`).toBeGreaterThan(0);
    const move = moves[Math.floor(rand() * moves.length)]!;
    const before = JSON.stringify(s);
    const { state, events } = v.applyMove(s, move);
    expect(JSON.stringify(s), 'input state mutated').toBe(before);
    expect(total(state)).toBe(seeds);
    expect(state.pits.every((n) => n >= 0)).toBe(true);
    expect(events.length).toBeGreaterThan(0);
    s = state;
  }
  return s;
}

const ids: VariantId[] = ['kalah', 'oware', 'bao-kujifunza'];

describe.each(ids)('%s random playouts', (id) => {
  const v = getVariant(id);
  it('conserves seeds, never mutates input, always has a move until the end', () => {
    let finished = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const end = playout(v, seed);
      if (end.winner !== null) {
        finished++;
        expect(v.legalMoves(end)).toEqual([]);
      }
    }
    // Kalah and Oware always end; Bao games almost always end well within 1000 plies.
    expect(finished).toBeGreaterThan(190);
  });

  it('rejects illegal moves', () => {
    const s = v.initialState();
    expect(() => v.applyMove(s, { pit: 99 })).toThrow(/Illegal/);
  });

  it('is deterministic', () => {
    expect(playout(v, 42)).toEqual(playout(v, 42));
  });
});
