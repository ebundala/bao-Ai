import { describe, expect, it } from 'vitest';
import {
  checkSettings,
  dailyReward,
  DEFAULT_SETTINGS,
  GameSettings,
  isStake,
  leaguePool,
  leaguePrizeTable,
  leagueStandings,
  leagueTermsOf,
  minStake,
  parseSettings,
  SETTINGS_SPEC,
  stakeShares,
} from '@bao/engine';
import { newGame, pairOrWait } from '../../src/logic';
import { claimAdReward, claimDaily, defaultWallet, settleGame, defaultProfile } from '../../src/progress';
import { newLeague } from '../../src/league';
import { prepareChat } from '../../src/chat';

const T0 = Date.UTC(2026, 10, 12, 10);
const D = DEFAULT_SETTINGS;
const custom = (over: Partial<GameSettings>): GameSettings => ({ ...D, ...over });

describe('remote settings', () => {
  it('describes every setting, and every default passes its own check', () => {
    expect(SETTINGS_SPEC.map((s) => s.key).sort()).toEqual(Object.keys(D).sort());
    expect(checkSettings(D)).toEqual({ problems: [], settings: D });
  });

  it('reads the document field by field, keeping defaults for anything missing or bad', () => {
    const s = parseSettings({ starterCoins: 250, rake: 0.9, stakeTables: [50, 10], turnSeconds: 45, junk: 1 });
    expect(s.starterCoins).toBe(250);
    expect(s.turnSeconds).toBe(45);
    expect(s.rake).toBe(D.rake); // above the 0.5 limit
    expect(s.stakeTables).toEqual(D.stakeTables); // not ascending
    expect(parseSettings(null)).toEqual(D);
    // Fields that don't make sense together fall back to all the defaults.
    expect(parseSettings({ leagueMinPlayers: 6, leagueMaxPlayers: 4 })).toEqual(D);
  });

  it('checks a save strictly, naming each problem', () => {
    const { problems, settings } = checkSettings({ ...D, rake: 0.9, stakeTables: [50, 10], leaguePrizes: [0.7, 0.5], extra: 1 });
    expect(settings).toBeNull();
    expect(problems).toEqual([
      'Coins: Stake tables must go up from one value to the next',
      'Coins: House cut must be a number from 0–0.5',
      'Unknown setting “extra”',
    ]);
    expect(checkSettings({ ...D, leaguePrizes: [0.7, 0.5] }).problems).toEqual(['Leagues: the prize split adds up to more than the whole pool']);
    expect(checkSettings({ ...D, starterCoins: undefined }).problems).toEqual(['Coins: Starting coins must be a number from 0–100000']);
  });

  it('drives coins: starting coins, tables, daily bonus, ad rewards and refills', () => {
    const s = custom({ starterCoins: 300, stakeTables: [25, 100], dailyStreak: [5, 15], proDailyMultiplier: 3, adReward: 7, adRewardsPerDay: 1, refillReward: 40, refillsPerDay: 1 });
    expect(defaultWallet(s).coins).toBe(300);
    expect(minStake(s)).toBe(25);
    expect([isStake(25, s), isStake(10, s)]).toEqual([true, false]);
    expect([dailyReward(1, false, s), dailyReward(9, false, s), dailyReward(2, true, s)]).toEqual([5, 15, 45]);
    expect(claimDaily({ ...defaultWallet(s), coins: 0 }, T0, s).coins).toBe(5);
    const w = claimAdReward({ ...defaultWallet(s), coins: 100 }, T0, s);
    expect(w.coins).toBe(107);
    expect(() => claimAdReward(w, T0 + 1, s)).toThrow();
    expect(claimAdReward({ ...defaultWallet(s), coins: 24 }, T0, s).coins).toBe(64);
  });

  it('lets a game keep the cut and time per move it started with', () => {
    const g = newGame('kalah', 'a', 'b', T0, () => 0, custom({ rake: 0.2, turnSeconds: 30 }));
    expect(g.turnDeadline).toBe(T0 + 30_000);
    expect([g.turnMs, g.rake]).toEqual([30_000, 0.2]);
    // Settled later, under different settings: still the game's own 20% cut.
    const done = { ...g, stake: 50, status: 'finished' as const, winner: 0 as const };
    const { coins } = settleGame(done, [defaultProfile('a', T0), defaultProfile('b', T0)], custom({ rake: 0 }));
    expect(coins).toEqual([80, 0]);
    // Older games without a kept cut use the default.
    expect(settleGame({ ...done, rake: undefined }, [defaultProfile('a', T0), defaultProfile('b', T0)]).coins).toEqual([90, 0]);
  });

  it('lets a league keep its cut, prize split and points', () => {
    const input = { name: 'Friday', variant: 'kalah' as const, fee: 100, days: 7 };
    const league = newLeague('L', 'CODE', 'a', 'A', input, T0, custom({ rake: 0.2, leaguePrizes: [0.6, 0.4], leaguePointsWin: 2, leaguePointsDraw: 1 }));
    const full = { ...league, players: ['a', 'b', 'c'] };
    expect(leagueTermsOf(full)).toEqual({ rake: 0.2, prizes: [0.6, 0.4], points: { win: 2, draw: 1 } });
    expect(leaguePool(full)).toBe(240);
    expect(leaguePrizeTable(leaguePool(full), leagueTermsOf(full).prizes)).toEqual([144, 96]);
    const played = { ...full, status: 'running' as const, fixtures: [{ a: 'a', b: 'b', result: 'a' as const, gameId: null, inviteCode: null }] };
    expect(leagueStandings(played)[0]).toMatchObject({ uid: 'a', points: 2 });
  });

  it('drives matchmaking and chat limits', () => {
    const s = custom({ matchmakingSeconds: 30, chatMaxPerGame: 1, chatMinGapSeconds: 5 });
    expect(pairOrWait({ uid: 'a', since: T0 }, 'b', T0 + 31_000, s).kind).toBe('wait');
    expect(pairOrWait({ uid: 'a', since: T0 }, 'b', T0 + 29_000, s).kind).toBe('match');
    const game = newGame('kalah', 'a', 'b', T0);
    expect(() => prepareChat(game, 'a', { text: 'hi' }, { last: T0, count: 0 }, T0 + 4_000, s)).toThrow('Slow down');
    expect(() => prepareChat(game, 'a', { text: 'hi' }, { last: 0, count: 1 }, T0, s)).toThrow('enough chat');
  });

  it('lets one player sponsor both stakes, and refunds a draw to whoever paid', () => {
    expect(stakeShares(50, 'each')).toEqual({ host: 50, guest: 50 });
    expect(stakeShares(50, undefined)).toEqual({ host: 50, guest: 50 });
    expect(stakeShares(50, 'host')).toEqual({ host: 100, guest: 0 });
    expect(stakeShares(50, 'guest')).toEqual({ host: 0, guest: 100 });
    const g = { ...newGame('kalah', 'a', 'b', T0, () => 0), stake: 50, rake: 0.1, paid: [100, 0] as [number, number] };
    const profiles: [ReturnType<typeof defaultProfile>, ReturnType<typeof defaultProfile>] = [defaultProfile('a', T0), defaultProfile('b', T0)];
    // The pot is still both stakes: the winner gets it less the cut, whoever paid.
    expect(settleGame({ ...g, status: 'finished', winner: 1 }, profiles).coins).toEqual([0, 90]);
    // A draw gives the sponsor back what they put in.
    expect(settleGame({ ...g, status: 'finished', winner: 'draw' }, profiles).coins).toEqual([100, 0]);
  });
});
