import { describe, expect, it } from 'vitest';
import { getVariant, VariantId } from '@bao/engine';
import { framesFromEvents, MAX_TOTAL_MS } from '../src/game/playback';

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

describe.each(['kalah', 'oware', 'bao-kujifunza', 'bao-kiswahili'] as VariantId[])('%s playback', (id) => {
  it('every frame conserves seeds and the last frame equals the engine state', () => {
    const v = getVariant(id);
    const rand = rng(7);
    let s = v.initialState();
    const seeds = s.pits.reduce((a, b) => a + b, 0) + s.stores[0] + s.stores[1];
    for (let i = 0; i < 150 && s.winner === null; i++) {
      const moves = v.legalMoves(s);
      const { state, events } = v.applyMove(s, moves[Math.floor(rand() * moves.length)]!);
      const frames = framesFromEvents(s, events, state);
      for (const f of frames) {
        const onBoard = f.pits.reduce((a, b) => a + b, 0) + f.stores[0] + f.stores[1];
        expect(onBoard + f.hand).toBe(seeds);
        expect(f.pits.every((n) => n >= 0)).toBe(true);
      }
      // The frame before the final snapshot already matches it: no visual jump.
      const penultimate = frames.at(-2)!;
      expect(penultimate.pits).toEqual(state.pits);
      expect(penultimate.stores).toEqual(state.stores);
      expect(frames.reduce((t, f) => t + f.ms, 0)).toBeLessThanOrEqual(MAX_TOTAL_MS + frames.length * 16);
      s = state;
    }
  });
});
