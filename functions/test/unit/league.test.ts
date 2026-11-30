import { League, leagueStandings } from '@bao/engine';
import { describe, expect, it } from 'vitest';
import {
  cancelLeague,
  finishLeague,
  joinLeague,
  leaguePrizes,
  leaveLeague,
  newLeague,
  playableFixture,
  recordLeagueResult,
  startLeague,
  validateLeague,
} from '../../src/league';
import { GameError } from '../../src/logic';

const T0 = 1_700_000_000_000;
const code = (fn: () => unknown) => {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
};
const input = { name: 'Friday Bao', variant: 'kalah' as const, fee: 50, days: 7 };
const withPlayers = (...uids: string[]) =>
  uids.slice(1).reduce((l, u) => joinLeague(l, u, u.toUpperCase()), newLeague('L1', 'ABCDEF', uids[0]!, 'Host', input, T0));
/** Plays every fixture, the winner chosen by `pick` (or a draw). */
const playAll = (l: League, pick: (a: string, b: string) => string | 'draw') =>
  l.fixtures.reduce((acc, f, i) => {
    const w = pick(f.a, f.b);
    return recordLeagueResult(acc, i, w === 'draw' ? 'draw' : w === f.a ? 0 : 1);
  }, l);

describe('leagues', () => {
  it('checks what the host asks for', () => {
    expect(validateLeague({ name: '  Friday   Bao ', variant: 'kalah', fee: 50, days: 7 })).toEqual(input);
    expect(code(() => validateLeague({ ...input, fee: 7 }))).toBe('invalid-argument');
    expect(code(() => validateLeague({ ...input, days: 2 }))).toBe('invalid-argument');
    expect(code(() => validateLeague({ ...input, name: 'x' }))).toBe('invalid-argument');
    expect(code(() => validateLeague({ ...input, variant: 'chess' }))).toBe('invalid-argument');
  });

  it('lets friends join while open, up to the limit, once each', () => {
    const l = withPlayers('h', 'a', 'b');
    expect(l.players).toEqual(['h', 'a', 'b']);
    expect(code(() => joinLeague(l, 'a', 'A'))).toBe('failed-precondition');
    const full = withPlayers('h', 'a', 'b', 'c', 'd', 'e', 'f', 'g');
    expect(code(() => joinLeague(full, 'z', 'Z'))).toBe('failed-precondition');
    expect(code(() => joinLeague(undefined, 'z', 'Z'))).toBe('not-found');
  });

  it('refunds a player who leaves, and everyone when the host calls it off', () => {
    const l = withPlayers('h', 'a', 'b');
    const left = leaveLeague(l, 'a');
    expect(left.league.players).toEqual(['h', 'b']);
    expect(left.refunds).toEqual({ a: 50 });
    const off = leaveLeague(l, 'h');
    expect(off.league.status).toBe('cancelled');
    expect(off.refunds).toEqual({ h: 50, a: 50, b: 50 });
    expect(cancelLeague(l).refunds).toEqual(off.refunds);
  });

  it('starts as a round robin: everyone plays everyone once', () => {
    expect(code(() => startLeague(withPlayers('h', 'a'), 'h', T0))).toBe('failed-precondition');
    expect(code(() => startLeague(withPlayers('h', 'a', 'b'), 'a', T0))).toBe('permission-denied');
    const l = startLeague(withPlayers('h', 'a', 'b', 'c'), 'h', T0, () => 0.5);
    expect(l.status).toBe('running');
    expect(l.endsAt).toBe(T0 + 7 * 86_400_000);
    expect(l.fixtures).toHaveLength(6);
    const pairs = l.fixtures.map((f) => [f.a, f.b].sort().join('-')).sort();
    expect(new Set(pairs).size).toBe(6);
    expect(code(() => leaveLeague(l, 'a'))).toBe('failed-precondition');
    expect(code(() => joinLeague(l, 'z', 'Z'))).toBe('failed-precondition');
  });

  it('only lets the two players start an unplayed match while the league runs', () => {
    const l = startLeague(withPlayers('h', 'a', 'b'), 'h', T0, () => 0.5);
    const f = l.fixtures[0]!;
    const outsider = ['h', 'a', 'b'].find((p) => p !== f.a && p !== f.b)!;
    expect(playableFixture(l, f.a, 0, T0)).toBe(f);
    expect(code(() => playableFixture(l, outsider, 0, T0))).toBe('permission-denied');
    expect(code(() => playableFixture(l, f.a, 9, T0))).toBe('invalid-argument');
    expect(code(() => playableFixture(l, f.a, 0, l.endsAt! + 1))).toBe('failed-precondition');
    const played = recordLeagueResult(l, 0, 'draw');
    expect(code(() => playableFixture(played, f.a, 0, T0))).toBe('failed-precondition');
  });

  it('scores 3 a win and 1 a draw, finishes after the last match and pays 50/30/20', () => {
    // h beats everyone, a beats b and c, b beats c.
    const rank = ['h', 'a', 'b', 'c'];
    const l = startLeague(withPlayers('h', 'a', 'b', 'c'), 'h', T0, () => 0.3);
    const done = playAll(l, (x, y) => (rank.indexOf(x) < rank.indexOf(y) ? x : y));
    expect(done.status).toBe('finished');
    expect(leagueStandings(done).map((r) => [r.uid, r.points])).toEqual([
      ['h', 9],
      ['a', 6],
      ['b', 3],
      ['c', 0],
    ]);
    // Fees 4 × 50 = 200, less the 10% house cut: a pool of 180.
    expect(done.prizes).toEqual({ h: 90, a: 54, b: 36, c: 0 });
  });

  it('shares prizes between players level on points and wins', () => {
    // Every match drawn: all level, so the whole pool (150 less the 10% cut) is shared evenly.
    const l = startLeague(withPlayers('h', 'a', 'b'), 'h', T0, () => 0.3);
    const draws = playAll(l, () => 'draw');
    expect(draws.prizes).toEqual({ h: 45, a: 45, b: 45 });
    // Unplayed matches at the deadline score nothing.
    const early = finishLeague(recordLeagueResult(l, 0, l.fixtures[0]!.a === 'h' ? 0 : 1));
    expect(early.status).toBe('finished');
    expect(early.prizes!.h).toBeGreaterThanOrEqual(67);
    expect(Object.values(early.prizes!).reduce((a, b) => a + b, 0)).toBe(135);
    expect(leaguePrizes(l)).toEqual({ h: 45, a: 45, b: 45 });
  });
});
