/**
 * Remote settings: the numbers that tune the game's economy and online play, kept in
 * Firestore at SETTINGS_CONFIG and edited in the admin portal. The app and the server both
 * read the same document. Every value falls back to its default here when the document,
 * or that field, is missing or out of range, so a bad edit can't break the game.
 *
 * SETTINGS_SPEC describes each setting (label, help, bounds); the portal draws its form
 * from it, so adding a setting here is all it takes to make it editable.
 */

export interface GameSettings {
  // Coins
  starterCoins: number;
  stakeTables: number[];
  rake: number;
  dailyStreak: number[];
  proDailyMultiplier: number;
  adReward: number;
  adRewardsPerDay: number;
  refillReward: number;
  refillsPerDay: number;
  // Leagues
  leagueFees: number[];
  leagueDays: number[];
  leagueMinPlayers: number;
  leagueMaxPlayers: number;
  leaguePrizes: number[];
  leaguePointsWin: number;
  leaguePointsDraw: number;
  leagueOpenDays: number;
  // Online play
  turnSeconds: number;
  matchmakingSeconds: number;
  botOfferSeconds: number;
  inviteHours: number;
  ratingK: number;
  // Chat
  chatMaxLength: number;
  chatMinGapSeconds: number;
  chatMaxPerGame: number;
  // Ads
  adsEveryGames: number;
  adsMinGapMinutes: number;
  /** 1: invite pages offer Android visitors the app on Google Play (once it's live there). */
  installPromptAndroid: number;
}

export type SettingKey = keyof GameSettings;

export interface SettingSpec {
  key: SettingKey;
  section: 'Coins' | 'Leagues' | 'Online play' | 'Chat' | 'Ads' | 'Invites';
  label: string;
  help: string;
  /** int / number: a single value; ints / fractions: a list (fractions are 0–1). */
  type: 'int' | 'number' | 'ints' | 'fractions';
  min: number;
  max: number;
  /** Lists: how many items. */
  minItems?: number;
  maxItems?: number;
  /** Lists: must go up from one item to the next. */
  ascending?: boolean;
  /** Shown after the value, e.g. "coins". */
  unit?: string;
}

export const SETTINGS_CONFIG = { collection: 'config', doc: 'settings' } as const;

export const DEFAULT_SETTINGS: GameSettings = {
  starterCoins: 100,
  stakeTables: [10, 50, 200, 1000],
  rake: 0.1,
  dailyStreak: [20, 30, 40, 50, 60, 80, 100],
  proDailyMultiplier: 2,
  adReward: 20,
  adRewardsPerDay: 3,
  refillReward: 50,
  refillsPerDay: 3,
  leagueFees: [10, 50, 200, 1000],
  leagueDays: [3, 7, 14],
  leagueMinPlayers: 3,
  leagueMaxPlayers: 8,
  leaguePrizes: [0.5, 0.3, 0.2],
  leaguePointsWin: 3,
  leaguePointsDraw: 1,
  leagueOpenDays: 7,
  turnSeconds: 60,
  matchmakingSeconds: 120,
  botOfferSeconds: 30,
  inviteHours: 24,
  ratingK: 32,
  chatMaxLength: 200,
  chatMinGapSeconds: 1,
  chatMaxPerGame: 100,
  adsEveryGames: 3,
  adsMinGapMinutes: 3,
  installPromptAndroid: 0,
};

export const SETTINGS_SPEC: SettingSpec[] = [
  { key: 'starterCoins', section: 'Coins', label: 'Starting coins', help: 'Coins a new player starts with.', type: 'int', min: 0, max: 100_000, unit: 'coins' },
  { key: 'stakeTables', section: 'Coins', label: 'Stake tables', help: 'Stakes players can play online for, lowest first. Each table has its own matchmaking queue. Below the lowest, a player is offered a refill.', type: 'ints', min: 1, max: 1_000_000, minItems: 1, maxItems: 8, ascending: true, unit: 'coins' },
  { key: 'rake', section: 'Coins', label: 'House cut', help: 'Share of every pot and league pool removed from the game, rounded up (0.1 is 10%). This is what keeps coins scarce. Applies to games and leagues that start after the change.', type: 'number', min: 0, max: 0.5 },
  { key: 'dailyStreak', section: 'Coins', label: 'Daily bonus by streak day', help: 'Coins for day 1, 2, 3… of a daily streak; after the last day it keeps paying the last amount. Missing a day starts over.', type: 'ints', min: 0, max: 100_000, minItems: 1, maxItems: 31, unit: 'coins' },
  { key: 'proDailyMultiplier', section: 'Coins', label: 'Bao Pro daily bonus multiplier', help: 'Bao Pro players get the daily bonus times this.', type: 'number', min: 1, max: 10, unit: '×' },
  { key: 'adReward', section: 'Coins', label: 'Rewarded ad', help: 'Coins for watching a rewarded ad.', type: 'int', min: 0, max: 10_000, unit: 'coins' },
  { key: 'adRewardsPerDay', section: 'Coins', label: 'Rewarded ads per day', help: 'How many ad rewards a player can get each UTC day.', type: 'int', min: 0, max: 50 },
  { key: 'refillReward', section: 'Coins', label: 'Refill', help: 'Bigger ad reward for players who can’t afford the lowest table.', type: 'int', min: 0, max: 10_000, unit: 'coins' },
  { key: 'refillsPerDay', section: 'Coins', label: 'Refills per day', help: 'How many refills a broke player can get each UTC day.', type: 'int', min: 0, max: 50 },

  { key: 'leagueFees', section: 'Leagues', label: 'Entry fees', help: 'Fees a league can be created with, lowest first.', type: 'ints', min: 1, max: 1_000_000, minItems: 1, maxItems: 8, ascending: true, unit: 'coins' },
  { key: 'leagueDays', section: 'Leagues', label: 'Lengths', help: 'How long a league can run, shortest first.', type: 'ints', min: 1, max: 60, minItems: 1, maxItems: 6, ascending: true, unit: 'days' },
  { key: 'leagueMinPlayers', section: 'Leagues', label: 'Fewest players to start', help: 'A league can start once this many have joined.', type: 'int', min: 2, max: 12 },
  { key: 'leagueMaxPlayers', section: 'Leagues', label: 'Most players', help: 'Every player plays every other once, so matches grow fast: 8 players is 28 matches.', type: 'int', min: 2, max: 12 },
  { key: 'leaguePrizes', section: 'Leagues', label: 'Prize split', help: 'Share of the pool for 1st, 2nd, 3rd… (0–1 each, at most 1 in total). Anything left over goes to 1st. Applies to leagues created after the change.', type: 'fractions', min: 0, max: 1, minItems: 1, maxItems: 6 },
  { key: 'leaguePointsWin', section: 'Leagues', label: 'Points for a win', help: 'Applies to leagues created after the change.', type: 'int', min: 0, max: 10 },
  { key: 'leaguePointsDraw', section: 'Leagues', label: 'Points for a draw', help: 'Applies to leagues created after the change.', type: 'int', min: 0, max: 10 },
  { key: 'leagueOpenDays', section: 'Leagues', label: 'Unstarted leagues close after', help: 'An open league nobody starts is called off and refunded after this long.', type: 'int', min: 1, max: 60, unit: 'days' },

  { key: 'turnSeconds', section: 'Online play', label: 'Time per move', help: 'A player who doesn’t move in time loses the game.', type: 'int', min: 10, max: 600, unit: 'seconds' },
  { key: 'matchmakingSeconds', section: 'Online play', label: 'Matchmaking wait', help: 'How long a waiting player stays in the queue to be paired.', type: 'int', min: 30, max: 1800, unit: 'seconds' },
  { key: 'botOfferSeconds', section: 'Online play', label: 'Offer a computer game after', help: 'While searching, after this long the app offers a game against the computer instead.', type: 'int', min: 5, max: 600, unit: 'seconds' },
  { key: 'inviteHours', section: 'Online play', label: 'Invite links last', help: 'How long a friend invite can be joined.', type: 'int', min: 1, max: 720, unit: 'hours' },
  { key: 'ratingK', section: 'Online play', label: 'Rating change (Elo K)', help: 'Most rating points a single game can move. Higher means ratings move faster.', type: 'int', min: 4, max: 100 },

  { key: 'chatMaxLength', section: 'Chat', label: 'Longest message', help: 'Characters per chat message.', type: 'int', min: 10, max: 1000, unit: 'characters' },
  { key: 'chatMinGapSeconds', section: 'Chat', label: 'Time between messages', help: 'A player must wait this long between messages.', type: 'number', min: 0, max: 60, unit: 'seconds' },
  { key: 'chatMaxPerGame', section: 'Chat', label: 'Messages per game', help: 'Most messages one player can send in a game.', type: 'int', min: 0, max: 1000 },

  { key: 'adsEveryGames', section: 'Ads', label: 'Ad between games every', help: 'Show an ad after this many finished games (never for Bao Pro). 0 turns these ads off.', type: 'int', min: 0, max: 50, unit: 'games' },
  { key: 'adsMinGapMinutes', section: 'Ads', label: 'Least time between ads', help: 'Never show ads between games closer together than this.', type: 'number', min: 0, max: 120, unit: 'minutes' },
  { key: 'installPromptAndroid', section: 'Invites', label: 'Offer the app on Google Play', help: '1 shows Android visitors of an invite link a Get-it-on-Google-Play button first; the invite carries through the install, so a new player lands on that game. Leave at 0 until Bao is live on Google Play.', type: 'int', min: 0, max: 1 },
];

const SPEC_BY_KEY = new Map(SETTINGS_SPEC.map((s) => [s.key, s]));

/** What's wrong with one setting's value, or null if it's fine. */
export function settingProblem(spec: SettingSpec, value: unknown): string | null {
  const inRange = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= spec.min && n <= spec.max;
  const whole = (n: unknown) => Number.isInteger(n);
  const range = `${spec.min}–${spec.max}`;
  if (spec.type === 'int' || spec.type === 'number') {
    if (!inRange(value)) return `must be a number from ${range}`;
    if (spec.type === 'int' && !whole(value)) return 'must be a whole number';
    return null;
  }
  if (!Array.isArray(value)) return 'must be a list of numbers';
  if (spec.minItems !== undefined && value.length < spec.minItems) return `needs at least ${spec.minItems} value${spec.minItems === 1 ? '' : 's'}`;
  if (spec.maxItems !== undefined && value.length > spec.maxItems) return `takes at most ${spec.maxItems} values`;
  if (!value.every(inRange)) return `each value must be from ${range}`;
  if (spec.type === 'ints' && !value.every(whole)) return 'each value must be a whole number';
  if (spec.ascending && value.some((v, i) => i > 0 && v <= value[i - 1])) return 'must go up from one value to the next';
  return null;
}

/** Problems that involve more than one setting. */
function crossProblems(s: GameSettings): string[] {
  const problems: string[] = [];
  if (s.leagueMinPlayers > s.leagueMaxPlayers) problems.push('Leagues: the fewest players to start can’t be more than the most players');
  if (s.leaguePrizes.reduce((a, b) => a + b, 0) > 1.000001) problems.push('Leagues: the prize split adds up to more than the whole pool');
  if (s.leaguePrizes.length > s.leagueMinPlayers) problems.push('Leagues: there are more prize places than the fewest players a league can have');
  return problems;
}

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/**
 * Settings from the config document, field by field: anything missing or out of range keeps
 * its default (and if the fields together don't make sense, all the defaults are used).
 */
export function parseSettings(data: unknown): GameSettings {
  const raw = (data ?? {}) as Record<string, unknown>;
  const s = clone(DEFAULT_SETTINGS) as unknown as Record<string, unknown>;
  for (const spec of SETTINGS_SPEC) {
    const v = raw[spec.key];
    if (v !== undefined && settingProblem(spec, v) === null) s[spec.key] = clone(v);
  }
  const settings = s as unknown as GameSettings;
  return crossProblems(settings).length ? clone(DEFAULT_SETTINGS) : settings;
}

/** Checks settings strictly, as the admin portal saves them: every field, each one right. */
export function checkSettings(data: unknown): { problems: string[]; settings: GameSettings | null } {
  const raw = (data ?? {}) as Record<string, unknown>;
  const problems: string[] = [];
  for (const spec of SETTINGS_SPEC) {
    const p = settingProblem(spec, raw[spec.key]);
    if (p) problems.push(`${spec.section}: ${spec.label} ${p}`);
  }
  for (const key of Object.keys(raw)) if (!SPEC_BY_KEY.has(key as SettingKey)) problems.push(`Unknown setting “${key}”`);
  if (problems.length) return { problems, settings: null };
  const settings = parseSettings(raw);
  const cross = crossProblems(raw as unknown as GameSettings);
  return cross.length ? { problems: cross, settings: null } : { problems: [], settings };
}

// ——— Derived values ———

/** The lowest stake table: below it a player can't play online (and is offered a refill). */
export const minStake = (s: GameSettings = DEFAULT_SETTINGS) => s.stakeTables[0]!;
export const isStake = (stake: unknown, s: GameSettings = DEFAULT_SETTINGS): stake is number =>
  typeof stake === 'number' && s.stakeTables.includes(stake);
/** The house cut of a pot (rounded up, so every paid game removes coins). */
export const rakeOf = (pot: number, rake: number = DEFAULT_SETTINGS.rake) => Math.ceil(pot * rake);
/** What the winner of a game at this stake receives: both stakes less the cut. */
export const winnings = (stake: number, rake: number = DEFAULT_SETTINGS.rake) => 2 * stake - rakeOf(2 * stake, rake);
/** The daily bonus for a day of the streak (from the last day on it pays the last amount). */
export const dailyReward = (streak: number, pro: boolean, s: GameSettings = DEFAULT_SETTINGS) =>
  Math.round(s.dailyStreak[Math.min(Math.max(streak, 1), s.dailyStreak.length) - 1]! * (pro ? s.proDailyMultiplier : 1));
