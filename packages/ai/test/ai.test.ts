import { describe, expect, it } from 'vitest';
import { getVariant, GameState, Variant, VariantId } from '@bao/engine';
import { chooseMove, Level } from '../src';

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

function match(v: Variant<any>, south: Level, north: Level, seed: number): GameState {
  const random = rng(seed);
  let s = v.initialState();
  while (s.winner === null && s.ply < 400) {
    const level = s.toMove === 0 ? south : north;
    const move = chooseMove(v, s, level, { random, depth: 3 });
    expect(v.legalMoves(s)).toContainEqual(move);
    s = v.applyMove(s, move).state;
  }
  return s;
}

describe.each(['kalah', 'oware', 'bao-kujifunza', 'bao-kiswahili'] as VariantId[])('%s bots', (id) => {
  const v = getVariant(id);

  it('always play legal moves', () => {
    match(v, 'easy', 'medium', 1);
    match(v, 'hard', 'easy', 2);
  });

  it('hard beats easy most of the time', () => {
    let wins = 0;
    for (let seed = 1; seed <= 10; seed++) {
      // Alternate sides so first-move advantage doesn't decide the result.
      const hardIsSouth = seed % 2 === 0;
      const end = match(v, hardIsSouth ? 'hard' : 'easy', hardIsSouth ? 'easy' : 'hard', seed);
      if (end.winner === (hardIsSouth ? 0 : 1)) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(8);
  });
});
