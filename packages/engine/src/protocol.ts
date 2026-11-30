import type { GameEvent, GameState, Move, VariantId, Winner } from './types';

/**
 * Online play protocol shared by the app and Cloud Functions.
 * Game documents live at games/{gameId} and are written only by the server.
 */
export type EndReason = 'normal' | 'timeout' | 'resign';

/** Document stored at games/{gameId}. */
export interface OnlineGame {
  variant: VariantId;
  /** [South uid, North uid]. South moves first. */
  players: [string, string];
  state: GameState;
  /** Number of moves applied; clients send it back to reject stale moves. */
  seq: number;
  status: 'active' | 'finished';
  winner: Winner;
  endReason: EndReason | null;
  lastMove: Move | null;
  /** A league match: the result is recorded in that league. */
  league?: LeagueRef;
  /** Coins each player put in (the table's stake; 0 for league matches). Missing on games from before stakes. */
  stake?: number;
  /** Events of the last move so the other client can animate it. */
  lastEvents: GameEvent[];
  /** Epoch ms by which the player to move must move. */
  turnDeadline: number;
  createdAt: number;
  updatedAt: number;
  /** Players who asked for a rematch after the game ended. */
  rematchBy?: string[];
  /** Set once both players asked: the new game's id. */
  rematchGameId?: string | null;
  /** Display names at the time the game started, [South, North]. */
  names?: [string, string];
  /** Ratings before the game, [South, North]. */
  ratings?: [number, number];
  /** Rating change applied when the game ended, [South, North]. */
  ratingDelta?: [number, number] | null;
}

/** Document stored at queues/{variant}_{stake} (see queueId): at most one waiting player per table. */
export interface QueueTicket {
  uid: string;
  since: number;
}

/** Document at tickets/{uid}: tells a waiting player which game they were matched into. */
export interface Ticket {
  variant: VariantId;
  /** The table the player is waiting at. */
  stake?: number;
  gameId: string | null;
  since: number;
}

/** Document at invites/{code}: a private game waiting for a friend. */
export interface Invite {
  code: string;
  variant: VariantId;
  /** uid of the player who created the invite. */
  host: string;
  createdAt: number;
  expiresAt: number;
  /** Set when the friend joins. */
  gameId: string | null;
  /** Each player's stake (the host's table); the friend pays it on joining. */
  stake?: number;
  /** League match: only this player may join, and the result counts in the league. */
  guest?: string;
  league?: LeagueRef;
}

export const START_RATING = 1200;

/** Document at profiles/{uid}: public to signed-in players. */
export interface Profile {
  name: string;
  /** Elo per variant; absent until the first rated game. */
  ratings: Partial<Record<VariantId, number>>;
  stats: Partial<Record<VariantId, { played: number; won: number; drawn: number }>>;
  createdAt: number;
}

/** Document at wallets/{uid}: only its owner can read it. */
export interface Wallet {
  coins: number;
  owned: ThemeId[];
  equipped: ThemeId;
  /** Epoch ms of the last daily bonus. */
  lastDaily: number;
  /** Days in a row the daily bonus was claimed (1 on the first day, or after a missed day). */
  streak?: number;
  /** Rewarded-ad coins claimed today (UTC day number and count). */
  adDay?: number;
  adCount?: number;
  /** Refill ads claimed today (only offered when the player can't afford the lowest table). */
  refillDay?: number;
  refillCount?: number;
  /**
   * Bao Pro: epoch ms the bao_pro entitlement is active until (PRO_LIFETIME for
   * the lifetime purchase). Set only by the server after checking RevenueCat.
   */
  proUntil?: number | null;
}

/** Document at friends/{uid}/list/{friendUid}. */
export interface Friend {
  uid: string;
  name: string;
  since: number;
}

export type ThemeId = 'classic' | 'savanna' | 'ebony' | 'ocean' | 'gold' | 'baobab';
export interface ThemeInfo {
  name: string;
  /** Coins to buy it (0: free, or not sold for coins when `pro`). */
  price: number;
  /** Only with Bao Pro: can't be bought with coins, usable while Pro is active. */
  pro?: true;
}
/**
 * Board themes. Coin boards are a lasting coin sink for everyone, Pro players included (Pro
 * doesn't unlock them); Pro gets its own board instead. Colors live in the app; prices here so
 * the server can check them.
 */
export const THEMES: Record<ThemeId, ThemeInfo> = {
  classic: { name: 'Classic', price: 0 },
  savanna: { name: 'Savanna', price: 300 },
  ebony: { name: 'Ebony', price: 500 },
  ocean: { name: 'Zanzibar Sea', price: 500 },
  gold: { name: 'Sultan’s Gold', price: 1000 },
  baobab: { name: 'Baobab Night', price: 0, pro: true },
};
export const isThemeId = (t: unknown): t is ThemeId => typeof t === 'string' && t in THEMES;

// ——— Coin economy ———
// Coins come in through the daily streak, rewarded ads and coin packs, and leave through the
// house cut on every pot and league pool, and through boards. The cut grows with the stakes
// people play for, so players who get rich move up the tables and remove more coins than the
// free sources give them: that keeps coins scarce enough to be worth having.

/**
 * Stake tables for online games. Both players put in the table's stake; the winner takes the
 * pot less the house cut, a draw gives each their stake back. Each table has its own queue.
 */
export const STAKE_TABLES = [10, 50, 200, 1000] as const;
export type Stake = (typeof STAKE_TABLES)[number];
export const isStake = (s: unknown): s is Stake => STAKE_TABLES.includes(s as Stake);
/** The lowest table: below this a player can't play online (and is offered a refill). */
export const MIN_STAKE: number = STAKE_TABLES[0];
/** Queue document id for a variant's table. */
export const queueId = (variant: VariantId, stake: number) => `${variant}_${stake}`;
/** The house cut of every pot and league pool (rounded up, so every paid game removes coins). */
export const RAKE = 0.1;
export const rakeOf = (pot: number) => Math.ceil(pot * RAKE);
/** What the winner of a game at this stake receives: both stakes less the cut. */
export const winnings = (stake: number) => 2 * stake - rakeOf(2 * stake);

/** Coins a new player starts with: ten games at the lowest table. */
export const STARTER_COINS = 100;
/**
 * Daily bonus by day of the streak (claimed on consecutive UTC days); from day 7 on it pays
 * the last amount. Missing a day starts the streak over. Bao Pro doubles it.
 */
export const DAILY_STREAK = [20, 30, 40, 50, 60, 80, 100] as const;
export const dailyReward = (streak: number, pro: boolean) =>
  DAILY_STREAK[Math.min(Math.max(streak, 1), DAILY_STREAK.length) - 1]! * (pro ? 2 : 1);
/** Coins for watching a rewarded ad, and how many times a day. */
export const AD_REWARD = 20;
export const AD_REWARDS_PER_DAY = 3;
/** A bigger ad reward, only for players who can't afford the lowest table. */
export const REFILL_REWARD = 50;
export const REFILLS_PER_DAY = 3;
/** Coin packs sold through the app stores (RevenueCat product ids). */
export const COIN_PACKS: Record<string, number> = { coins_500: 500, coins_1500: 1500 };
/** RevenueCat entitlement for Bao Pro: no ads, double daily bonus and the Pro board. */
export const PRO_ENTITLEMENT = 'bao_pro';
/** Bao Pro store products (RevenueCat product ids). */
export const PRO_PRODUCTS = { lifetime: 'lifetime', yearly: 'yearly', monthly: 'monthly' } as const;
/** RevenueCat offering that holds the coin packs (the current offering holds Pro). */
export const COINS_OFFERING = 'coins';
/** proUntil value for the lifetime purchase (latest representable date). */
export const PRO_LIFETIME = 8_640_000_000_000_000;

export const isProActive = (w: Pick<Wallet, 'proUntil'> | null | undefined, now: number) => (w?.proUntil ?? 0) > now;

/** Ready-made chat phrases, sent as ids so each player reads them in their own language. */
export const QUICK_CHATS = ['hello', 'goodLuck', 'niceMove', 'oops', 'wellPlayed', 'thanks'] as const;
export type QuickChat = (typeof QUICK_CHATS)[number];
/** Emoji that can be sent with one tap. */
export const CHAT_EMOJI = ['👍', '😄', '😮', '😅', '🔥', '🤝'] as const;
export const CHAT_MAX_LENGTH = 200;

/** Document at games/{gameId}/chat/{id}; written only by the server (sendChat). */
export interface ChatMessage {
  uid: string;
  /** Free text (already cleaned by the server), or… */
  text?: string;
  /** …one of the ready-made phrases. */
  quick?: QuickChat;
  at: number;
}

/** Points to a match in a league. */
export interface LeagueRef {
  id: string;
  /** Index into League.fixtures. */
  fixture: number;
}

/** Entry fees (the stake tables) and lengths a league can be created with. */
export const LEAGUE_FEES = STAKE_TABLES;
export const LEAGUE_DAYS = [3, 7, 14] as const;
export const LEAGUE_MIN_PLAYERS = 3;
export const LEAGUE_MAX_PLAYERS = 8;
/** Share of the pool for 1st, 2nd and 3rd. */
export const LEAGUE_PRIZES = [0.5, 0.3, 0.2] as const;
export const LEAGUE_POINTS = { win: 3, draw: 1, loss: 0 } as const;
/** An open league nobody starts is called off (and refunded) after this long. */
export const LEAGUE_OPEN_TTL_MS = 7 * 24 * 60 * 60_000;

/** One match of the round robin: `a` and `b` play once. */
export interface LeagueFixture {
  a: string;
  b: string;
  /** Who won, 'draw', or null while unplayed. */
  result: 'a' | 'b' | 'draw' | null;
  /** The game being played for it, once started. */
  gameId: string | null;
  /** Invite code while one player is waiting for the other. */
  inviteCode: string | null;
}

/**
 * Document at leagues/{id}; written only by the server, readable by its players.
 * Friends join with `code` and each pays `fee` into the pool; the top three share it.
 */
export interface League {
  id: string;
  name: string;
  variant: VariantId;
  fee: number;
  days: number;
  host: string;
  code: string;
  players: string[];
  names: Record<string, string>;
  status: 'open' | 'running' | 'finished' | 'cancelled';
  createdAt: number;
  startedAt: number | null;
  endsAt: number | null;
  fixtures: LeagueFixture[];
  /** Coins paid out to each player when the league finished. */
  prizes: Record<string, number> | null;
}

export interface LeagueStanding {
  uid: string;
  name: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  points: number;
}

/** The table: points, then wins, then who joined first. */
export function leagueStandings(league: League): LeagueStanding[] {
  const rows = new Map<string, LeagueStanding>(
    league.players.map((uid) => [uid, { uid, name: league.names[uid] ?? '?', played: 0, won: 0, drawn: 0, lost: 0, points: 0 }]),
  );
  for (const f of league.fixtures) {
    if (!f.result) continue;
    const a = rows.get(f.a);
    const b = rows.get(f.b);
    if (!a || !b) continue;
    a.played++;
    b.played++;
    if (f.result === 'draw') {
      a.drawn++;
      b.drawn++;
    } else {
      const [w, l] = f.result === 'a' ? [a, b] : [b, a];
      w.won++;
      l.lost++;
    }
  }
  for (const r of rows.values()) r.points = r.won * LEAGUE_POINTS.win + r.drawn * LEAGUE_POINTS.draw;
  const order = new Map(league.players.map((uid, i) => [uid, i]));
  return [...rows.values()].sort((x, y) => y.points - x.points || y.won - x.won || order.get(x.uid)! - order.get(y.uid)!);
}

/** Coins in the pool. */
/** Prize pool: every entry fee, less the house cut. */
export const leaguePool = (league: Pick<League, 'fee' | 'players'>) => {
  const fees = league.fee * league.players.length;
  return fees - rakeOf(fees);
};

/** Prize for each of the top three places (any rounding goes to 1st). */
export function leaguePrizeTable(pool: number): number[] {
  const p = LEAGUE_PRIZES.map((s) => Math.floor(pool * s));
  p[0]! += pool - p.reduce((a, b) => a + b, 0);
  return p;
}
