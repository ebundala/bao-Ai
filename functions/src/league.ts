import {
  DEFAULT_SETTINGS,
  GameSettings,
  League,
  LeagueFixture,
  leaguePool,
  leaguePrizeTable,
  leagueStandings,
  leagueTerms,
  leagueTermsOf,
  Winner,
} from '@bao/engine';
import { GameError, isVariant } from './logic';

export interface LeagueInput {
  name: string;
  variant: League['variant'];
  fee: number;
  days: number;
}

/** Checks what a host asked for. */
export function validateLeague(raw: Record<string, unknown>, s: GameSettings = DEFAULT_SETTINGS): LeagueInput {
  const name = typeof raw.name === 'string' ? raw.name.trim().replace(/\s+/g, ' ') : '';
  if (name.length < 2 || name.length > 30) throw new GameError('invalid-argument', 'League names are 2 to 30 characters');
  if (!isVariant(raw.variant)) throw new GameError('invalid-argument', 'Unknown variant');
  if (!s.leagueFees.includes(raw.fee as never)) throw new GameError('invalid-argument', 'Pick one of the entry fees');
  if (!s.leagueDays.includes(raw.days as never)) throw new GameError('invalid-argument', 'Pick how long the league runs');
  return { name, variant: raw.variant, fee: raw.fee as number, days: raw.days as number };
}

/** A new league keeps the cut, prize split and points in the settings when it's created. */
export function newLeague(
  id: string,
  code: string,
  host: string,
  hostName: string,
  input: LeagueInput,
  now: number,
  s: GameSettings = DEFAULT_SETTINGS,
): League {
  return {
    id,
    ...input,
    host,
    code,
    players: [host],
    names: { [host]: hostName },
    status: 'open',
    createdAt: now,
    startedAt: null,
    endsAt: null,
    fixtures: [],
    prizes: null,
    terms: leagueTerms(s),
  };
}

export function joinLeague(league: League | undefined, uid: string, name: string, s: GameSettings = DEFAULT_SETTINGS): League {
  if (!league) throw new GameError('not-found', 'No league with that code');
  if (league.players.includes(uid)) throw new GameError('failed-precondition', 'You’re already in this league');
  if (league.status !== 'open') throw new GameError('failed-precondition', 'That league has already started');
  if (league.players.length >= s.leagueMaxPlayers) throw new GameError('failed-precondition', 'That league is full');
  return { ...league, players: [...league.players, uid], names: { ...league.names, [uid]: name } };
}

/**
 * Leaving before the start refunds your fee. When the host leaves, the league is called off
 * and everyone is refunded. Returns the league and who gets how many coins back.
 */
export function leaveLeague(league: League | undefined, uid: string): { league: League; refunds: Record<string, number> } {
  if (!league || !league.players.includes(uid)) throw new GameError('not-found', 'You’re not in that league');
  if (league.status !== 'open') throw new GameError('failed-precondition', 'The league has started: play it out!');
  if (uid === league.host) return cancelLeague(league);
  const { [uid]: _gone, ...names } = league.names;
  return { league: { ...league, players: league.players.filter((p) => p !== uid), names }, refunds: { [uid]: league.fee } };
}

/** Calls an open league off, refunding everyone. */
export function cancelLeague(league: League): { league: League; refunds: Record<string, number> } {
  return {
    league: { ...league, status: 'cancelled' },
    refunds: Object.fromEntries(league.players.map((p) => [p, league.fee])),
  };
}

/** The host starts the league: everyone plays everyone once, in a mixed-up order. */
export function startLeague(league: League | undefined, uid: string, now: number, random = Math.random, s: GameSettings = DEFAULT_SETTINGS): League {
  if (!league) throw new GameError('not-found', 'No such league');
  if (league.host !== uid) throw new GameError('permission-denied', 'Only the host can start the league');
  if (league.status !== 'open') throw new GameError('failed-precondition', 'The league has already started');
  if (league.players.length < s.leagueMinPlayers) {
    throw new GameError('failed-precondition', `A league needs at least ${s.leagueMinPlayers} players`);
  }
  const fixtures: LeagueFixture[] = [];
  const ps = league.players;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      // Alternate who moves first so nobody always has the first move.
      const [a, b] = (i + j) % 2 === 0 ? [ps[i]!, ps[j]!] : [ps[j]!, ps[i]!];
      fixtures.push({ a, b, result: null, gameId: null, inviteCode: null });
    }
  }
  for (let i = fixtures.length - 1; i > 0; i--) {
    const k = Math.floor(random() * (i + 1));
    [fixtures[i], fixtures[k]] = [fixtures[k]!, fixtures[i]!];
  }
  return { ...league, status: 'running', startedAt: now, endsAt: now + league.days * 86_400_000, fixtures };
}

/** Checks that `uid` may play `fixture` now, and returns it. */
export function playableFixture(league: League | undefined, uid: string, index: unknown, now: number): LeagueFixture {
  if (!league) throw new GameError('not-found', 'No such league');
  if (league.status !== 'running') throw new GameError('failed-precondition', 'The league isn’t running');
  if (league.endsAt !== null && now > league.endsAt) throw new GameError('failed-precondition', 'The league is over');
  const f = typeof index === 'number' ? league.fixtures[index] : undefined;
  if (!f) throw new GameError('invalid-argument', 'No such match');
  if (f.a !== uid && f.b !== uid) throw new GameError('permission-denied', 'That’s not your match');
  if (f.result) throw new GameError('failed-precondition', 'That match has been played');
  if (f.gameId) throw new GameError('failed-precondition', 'That match is being played');
  return f;
}

/** Records a finished league game; when it was the last match, the league finishes too. */
export function recordLeagueResult(league: League, index: number, winner: Winner): League {
  const f = league.fixtures[index];
  if (!f || f.result || league.status !== 'running') return league;
  const result = winner === 'draw' ? 'draw' : winner === 0 ? 'a' : 'b';
  const fixtures = league.fixtures.map((x, i) => (i === index ? { ...x, result: result as LeagueFixture['result'] } : x));
  const next = { ...league, fixtures };
  return fixtures.every((x) => x.result) ? finishLeague(next) : next;
}

/** Ends the league and works out the prizes (unplayed matches score nothing). */
export function finishLeague(league: League): League {
  return { ...league, status: 'finished', prizes: leaguePrizes(league) };
}

/**
 * The top places share the pool by the league's prize split (50/30/20 by default). Players level on points and wins share the
 * prizes of the places they cover; any odd coin goes to whoever joined first.
 */
export function leaguePrizes(league: League): Record<string, number> {
  const table = leagueStandings(league);
  const prizes = leaguePrizeTable(leaguePool(league), leagueTermsOf(league).prizes);
  const out: Record<string, number> = Object.fromEntries(league.players.map((p) => [p, 0]));
  for (let i = 0; i < table.length && i < prizes.length; ) {
    let j = i;
    while (j + 1 < table.length && table[j + 1]!.points === table[i]!.points && table[j + 1]!.won === table[i]!.won) j++;
    const group = table.slice(i, j + 1);
    const total = prizes.slice(i, j + 1).reduce((a, b) => a + b, 0);
    const each = Math.floor(total / group.length);
    group.forEach((r, k) => (out[r.uid] = each + (k === 0 ? total - each * group.length : 0)));
    i = j + 1;
  }
  return out;
}
