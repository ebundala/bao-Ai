import { describe, expect, it } from 'vitest';
import {
  applySubmittedMove,
  claimTimeout,
  GameError,
  newGame,
  pairOrWait,
  resign,
  sanitizeMove,
  TICKET_TTL_MS,
  TURN_MS,
} from '../../src/logic';

const T0 = 1_700_000_000_000;
const game = () => newGame('kalah', 'alice', 'bob', T0, () => 0.1); // alice = South

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof GameError) return e.code;
    throw e;
  }
  return 'ok';
};

describe('newGame', () => {
  it('seats two players and starts the clock', () => {
    const g = game();
    expect(g.players).toEqual(['alice', 'bob']);
    expect(newGame('kalah', 'alice', 'bob', T0, () => 0.9).players).toEqual(['bob', 'alice']);
    expect(g.turnDeadline).toBe(T0 + TURN_MS);
    expect(g.seq).toBe(0);
  });

  it('refuses to pair a player with themselves', () => {
    expect(code(() => newGame('kalah', 'a', 'a', T0))).toBe('invalid-argument');
  });
});

describe('applySubmittedMove', () => {
  it('applies a legal move, bumps seq and resets the clock', () => {
    const g = applySubmittedMove(game(), 'alice', { pit: 0 }, 0, T0 + 1000);
    expect(g.seq).toBe(1);
    expect(g.state.toMove).toBe(1);
    expect(g.lastMove).toEqual({ pit: 0 });
    expect(g.lastEvents.length).toBeGreaterThan(0);
    expect(g.turnDeadline).toBe(T0 + 1000 + TURN_MS);
  });

  it('rejects outsiders, wrong turn, stale seq, illegal moves and late moves', () => {
    expect(code(() => applySubmittedMove(game(), 'mallory', { pit: 0 }, 0, T0))).toBe('permission-denied');
    expect(code(() => applySubmittedMove(game(), 'bob', { pit: 6 }, 0, T0))).toBe('failed-precondition');
    expect(code(() => applySubmittedMove(game(), 'alice', { pit: 0 }, 3, T0))).toBe('aborted');
    expect(code(() => applySubmittedMove(game(), 'alice', { pit: 7 }, 0, T0))).toBe('invalid-argument');
    expect(code(() => applySubmittedMove(game(), 'alice', { pit: 0 }, 0, T0 + TURN_MS + 1))).toBe('failed-precondition');
  });

  it('marks the game finished when the engine declares a winner', () => {
    const g = game();
    g.state = { ...g.state, pits: [0, 0, 0, 0, 0, 1, 2, 0, 0, 0, 0, 3], stores: [20, 22] };
    const end = applySubmittedMove(g, 'alice', { pit: 5 }, 0, T0);
    expect(end.status).toBe('finished');
    expect(end.winner).toBe(1);
    expect(end.endReason).toBe('normal');
    expect(code(() => applySubmittedMove(end, 'bob', { pit: 6 }, 1, T0))).toBe('failed-precondition');
  });
});

describe('sanitizeMove', () => {
  it('keeps only known fields', () => {
    expect(sanitizeMove({ pit: 3, dir: -1, kichwa: 'R', safari: true, evil: 'x' })).toEqual({
      pit: 3,
      dir: -1,
      kichwa: 'R',
      safari: true,
    });
    expect(sanitizeMove({ pit: 3, dir: 2, kichwa: 'X', safari: 'yes' })).toEqual({ pit: 3 });
    expect(code(() => sanitizeMove({ pit: '3' }))).toBe('invalid-argument');
    expect(code(() => sanitizeMove(null))).toBe('invalid-argument');
  });
});

describe('resign and timeout', () => {
  it('resigning gives the win to the opponent', () => {
    const g = resign(game(), 'alice', T0);
    expect(g.status).toBe('finished');
    expect(g.winner).toBe(1);
    expect(g.endReason).toBe('resign');
    expect(g.seq).toBe(1);
  });

  it('a timeout can only be claimed after the deadline and goes against the mover', () => {
    expect(code(() => claimTimeout(game(), T0 + TURN_MS))).toBe('failed-precondition');
    const g = claimTimeout(game(), T0 + TURN_MS + 1);
    expect(g.winner).toBe(1); // South (alice) was to move
    expect(g.endReason).toBe('timeout');
  });
});

describe('pairOrWait', () => {
  it('waits on an empty queue and matches a different waiting player', () => {
    expect(pairOrWait(null, 'a', T0)).toEqual({ kind: 'wait', ticket: { uid: 'a', since: T0 } });
    expect(pairOrWait({ uid: 'a', since: T0 }, 'b', T0 + 10)).toEqual({ kind: 'match', opponent: 'a' });
  });

  it('never matches a player with themselves and ignores stale tickets', () => {
    expect(pairOrWait({ uid: 'a', since: T0 }, 'a', T0 + 10).kind).toBe('wait');
    expect(pairOrWait({ uid: 'a', since: T0 }, 'b', T0 + TICKET_TTL_MS + 1)).toEqual({
      kind: 'wait',
      ticket: { uid: 'b', since: T0 + TICKET_TTL_MS + 1 },
    });
  });
});
