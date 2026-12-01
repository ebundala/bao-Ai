import { DEFAULT_SETTINGS as D } from '@bao/engine';
import { describe, expect, it } from 'vitest';
import { playbackMs } from '@bao/engine';
import {
  applySubmittedMove,
  checkJoin,
  claimTimeout,
  CODE_ALPHABET,
  GameError,
  inviteCodeFree,
  makeInviteCode,
  newInvite,
  normalizeCode,
  requestRematch,
  newGame,
  pairOrWait,
  resign,
  sanitizeMove,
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
    expect(g.turnDeadline).toBe(T0 + D.turnSeconds * 1000);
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
    // The next player's clock starts once they've watched the move play out.
    expect(g.turnDeadline).toBe(T0 + 1000 + playbackMs(g.lastEvents) + D.turnSeconds * 1000);
    expect(playbackMs(g.lastEvents)).toBeGreaterThan(0);
  });

  it('rejects outsiders, wrong turn, stale seq, illegal moves and late moves', () => {
    expect(code(() => applySubmittedMove(game(), 'mallory', { pit: 0 }, 0, T0))).toBe('permission-denied');
    expect(code(() => applySubmittedMove(game(), 'bob', { pit: 6 }, 0, T0))).toBe('failed-precondition');
    expect(code(() => applySubmittedMove(game(), 'alice', { pit: 0 }, 3, T0))).toBe('aborted');
    expect(code(() => applySubmittedMove(game(), 'alice', { pit: 7 }, 0, T0))).toBe('invalid-argument');
    expect(code(() => applySubmittedMove(game(), 'alice', { pit: 0 }, 0, T0 + D.turnSeconds * 1000 + 1))).toBe('failed-precondition');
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
    expect(code(() => claimTimeout(game(), T0 + D.turnSeconds * 1000))).toBe('failed-precondition');
    const g = claimTimeout(game(), T0 + D.turnSeconds * 1000 + 1);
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
    expect(pairOrWait({ uid: 'a', since: T0 }, 'b', T0 + D.matchmakingSeconds * 1000 + 1)).toEqual({
      kind: 'wait',
      ticket: { uid: 'b', since: T0 + D.matchmakingSeconds * 1000 + 1 },
    });
  });
});

describe('invites', () => {
  it('makes 6-character codes from an unambiguous alphabet', () => {
    const code = makeInviteCode();
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    expect([...code].every((c) => CODE_ALPHABET.includes(c))).toBe(true);
    expect(CODE_ALPHABET).not.toMatch(/[01ILO]/);
  });

  it('normalises typed codes and rejects junk', () => {
    expect(normalizeCode(' abc-def ')).toBe('ABCDEF');
    expect(code(() => normalizeCode('ABC'))).toBe('invalid-argument');
    expect(code(() => normalizeCode('ABCDE0'))).toBe('invalid-argument');
    expect(code(() => normalizeCode(42))).toBe('invalid-argument');
  });

  it('lets a friend join once, before expiry, but not the host', () => {
    const inv = newInvite('ABCDEF', 'oware', 'host', T0, 10);
    expect(checkJoin(inv, 'friend', T0 + 1000)).toBe(inv);
    expect(code(() => checkJoin(null, 'friend', T0))).toBe('not-found');
    expect(code(() => checkJoin(inv, 'host', T0))).toBe('failed-precondition');
    expect(code(() => checkJoin({ ...inv, gameId: 'g1' }, 'friend', T0))).toBe('failed-precondition');
    expect(code(() => checkJoin(inv, 'friend', T0 + D.inviteHours * 3_600_000 + 1))).toBe('failed-precondition');
  });

  it('only reuses codes of expired, unused invites', () => {
    const inv = newInvite('ABCDEF', 'oware', 'host', T0, 10);
    expect(inviteCodeFree(null, T0)).toBe(true);
    expect(inviteCodeFree(inv, T0 + 1)).toBe(false);
    expect(inviteCodeFree(inv, T0 + D.inviteHours * 3_600_000 + 1)).toBe(true);
    expect(inviteCodeFree({ ...inv, gameId: 'g' }, T0 + D.inviteHours * 3_600_000 + 1)).toBe(false);
  });
});

describe('rematch', () => {
  const finished = () => resign(game(), 'alice', T0);

  it('waits for both players, then starts a new game with seats swapped', () => {
    const one = requestRematch(finished(), 'alice', T0);
    expect(one.start).toBe(false);
    expect(one.game.rematchBy).toEqual(['alice']);
    const again = requestRematch(one.game, 'alice', T0);
    expect(again.start).toBe(false);
    const both = requestRematch(one.game, 'bob', T0 + 5);
    expect(both.start).toBe(true);
    if (both.start) {
      expect(both.next.players).toEqual(['bob', 'alice']);
      expect(both.next.variant).toBe('kalah');
      expect(both.next.status).toBe('active');
    }
  });

  it('is only for players of a finished game', () => {
    expect(code(() => requestRematch(game(), 'alice', T0))).toBe('failed-precondition');
    expect(code(() => requestRematch(finished(), 'eve', T0))).toBe('permission-denied');
    expect(code(() => requestRematch({ ...finished(), rematchGameId: 'x' }, 'bob', T0))).toBe('failed-precondition');
  });
});
