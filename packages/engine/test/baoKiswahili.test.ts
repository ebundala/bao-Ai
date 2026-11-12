import { describe, expect, it } from 'vitest';
import { baoBoard as b, baoKiswahili as v, GameState, nyumbaWorks } from '../src';
import { rng } from './helpers';

const P = b.pitIndex;

/** Empty board in the namua stage; both players still own their nyumba. */
function board(cells: [x: number, y: number, n: number][], stores: [number, number] = [5, 5]): GameState {
  const s: GameState = { ...v.initialState(), pits: Array(32).fill(0), stores };
  for (const [x, y, n] of cells) s.pits[P(x, y)] = n;
  return s;
}
const NORTH_ALIVE: [number, number, number][] = [[7, 3, 5]];

describe('bao la kiswahili setup', () => {
  it('matches the standard (and 2017 prototype) layout', () => {
    const s = v.initialState();
    expect(s.stores).toEqual([22, 22]);
    expect(s.phase).toBe('namua');
    expect(s.pits.reduce((a, c) => a + c, 0) + 44).toBe(64);
    expect(s.pits[P(4, 1)]).toBe(6);
    expect(s.pits[P(5, 1)]).toBe(2);
    expect(s.pits[P(6, 1)]).toBe(2);
    expect(s.pits[P(3, 2)]).toBe(6);
    expect(s.pits[P(2, 2)]).toBe(2);
    expect(s.pits[P(1, 2)]).toBe(2);
  });

  it('opens with takasa from the 2-seed pits, never from the working nyumba', () => {
    const pits = new Set(v.legalMoves(v.initialState()).map((m) => m.pit));
    expect([...pits].sort()).toEqual([P(5, 1), P(6, 1)].sort());
  });
});

describe('namua captures', () => {
  it('a kimbi capture is sown from the near kichwa with no choice', () => {
    const s = board([[1, 1, 1], [1, 2, 3], ...NORTH_ALIVE]);
    expect(v.legalMoves(s)).toEqual([{ pit: P(1, 1) }]);
    const { state, events } = v.applyMove(s, { pit: P(1, 1) });
    expect(events).toContainEqual({ type: 'capture', from: P(1, 2), count: 3, player: 0 });
    // placed seed makes (1,1)=2; 3 captured sown into (0,1), (1,1), (2,1)
    expect([0, 1, 2].map((x) => state.pits[P(x, 1)])).toEqual([1, 3, 1]);
    expect(state.stores).toEqual([4, 5]);
    expect(state.toMove).toBe(1);
  });

  it('captures are compulsory', () => {
    const s = board([[1, 1, 1], [1, 2, 3], [5, 1, 4], ...NORTH_ALIVE]);
    expect(v.legalMoves(s).every((m) => m.pit === P(1, 1))).toBe(true);
  });

  it('a middle capture lets the player pick the kichwa; capturing the nyumba ends its status', () => {
    const s = board([[3, 1, 1], [3, 2, 4], ...NORTH_ALIVE]);
    expect(v.legalMoves(s)).toEqual([
      { pit: P(3, 1), kichwa: 'L' },
      { pit: P(3, 1), kichwa: 'R' },
    ]);
    const { state, events } = v.applyMove(s, { pit: P(3, 1), kichwa: 'R' });
    // 4 seeds from the right kichwa going left: (7,1), (6,1), (5,1), (4,1)
    expect([7, 6, 5, 4].map((x) => state.pits[P(x, 1)])).toEqual([1, 1, 1, 1]);
    expect(state.meta.nyumba1).toBe(false);
    expect(events).toContainEqual({ type: 'nyumbaLost', player: 1 });
  });

  it('offers safari when a capture ends in the working nyumba', () => {
    // 5 captured seeds from the left kichwa end exactly in South's nyumba (4,1).
    const s = board([[1, 1, 1], [1, 2, 5], [4, 1, 6], ...NORTH_ALIVE]);
    const moves = v.legalMoves(s);
    expect(moves).toContainEqual({ pit: P(1, 1) });
    expect(moves).toContainEqual({ pit: P(1, 1), safari: true });

    const stop = v.applyMove(s, { pit: P(1, 1) }).state;
    expect(stop.pits[P(4, 1)]).toBe(7);
    expect(stop.meta.nyumba0).toBe(true);

    const safari = v.applyMove(s, { pit: P(1, 1), safari: true });
    expect(safari.state.pits[P(4, 1)]).toBe(0);
    expect(safari.state.meta.nyumba0).toBe(false);
    expect(safari.events).toContainEqual({ type: 'nyumbaLost', player: 0 });
  });
});

describe('namua takasa', () => {
  it('stops in the working nyumba instead of relaying from it', () => {
    const s = board([[2, 1, 1], [4, 1, 6], [0, 2, 1], ...NORTH_ALIVE]);
    expect(v.legalMoves(s)).toEqual([
      { pit: P(2, 1), dir: 1 },
      { pit: P(2, 1), dir: -1 },
    ]);
    const { state } = v.applyMove(s, { pit: P(2, 1), dir: 1 });
    expect(state.pits[P(3, 1)]).toBe(1);
    expect(state.pits[P(4, 1)]).toBe(7);
    expect(nyumbaWorks(state, 0)).toBe(true);
    expect(state.toMove).toBe(1);
  });

  it('prefers pits with 2+ seeds over singletons', () => {
    const s = board([[2, 1, 1], [6, 1, 3], ...NORTH_ALIVE]);
    expect(new Set(v.legalMoves(s).map((m) => m.pit))).toEqual(new Set([P(6, 1)]));
  });

  it('a kichwa sows inward only', () => {
    const s = board([[0, 1, 3], [7, 1, 2], ...NORTH_ALIVE]);
    expect(v.legalMoves(s)).toEqual([
      { pit: P(0, 1), dir: 1 },
      { pit: P(7, 1), dir: -1 },
    ]);
  });

  it('taxes the nyumba when it is the only occupied front pit', () => {
    const s = board([[4, 1, 6], [2, 0, 3], ...NORTH_ALIVE]);
    expect(v.legalMoves(s)).toEqual([
      { pit: P(4, 1), dir: 1 },
      { pit: P(4, 1), dir: -1 },
    ]);
    const { state, events } = v.applyMove(s, { pit: P(4, 1), dir: 1 });
    expect(events).toContainEqual({ type: 'tax', pit: P(4, 1), count: 2 });
    // 6 + 1 placed - 2 taxed; still owned, but below 6 it no longer works.
    expect(state.pits[P(4, 1)]).toBe(5);
    expect(state.pits[P(5, 1)]).toBe(1);
    expect(state.pits[P(6, 1)]).toBe(1);
    expect(state.meta.nyumba0).toBe(true);
    expect(nyumbaWorks(state, 0)).toBe(false);
  });
});

describe('stages', () => {
  it('switches to mtaji once both stores are empty', () => {
    const rand = rng(3);
    let s = v.initialState();
    let switched = false;
    while (s.winner === null && s.ply < 44) {
      const moves = v.legalMoves(s);
      const { state, events } = v.applyMove(s, moves[Math.floor(rand() * moves.length)]!);
      if (events.some((e) => e.type === 'phase')) switched = true;
      s = state;
    }
    if (s.winner === null) {
      expect(s.stores).toEqual([0, 0]);
      expect(s.phase).toBe('mtaji');
      expect(switched).toBe(true);
      expect(v.legalMoves(s).every((m) => m.dir !== undefined)).toBe(true);
    }
  });
});
