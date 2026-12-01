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

/** A board's id in the shop catalog (`classic` is the free default everyone has). */
export type ThemeId = string;
export const DEFAULT_THEME = 'classic';

/** How a board is drawn. Every board is a colour scheme, so new ones need no app update. */
export interface BoardColors {
  wood: string;
  woodEdge: string;
  pit: string;
  pitRim: string;
  seed: string;
  seedShade: string;
}

/**
 * An image laid over a board's wood (and its hand pits), e.g. a photo of carved wood or a
 * printed cloth. The board's colours still draw underneath: they show while the image loads,
 * when it can't be fetched, and in the pits, rims and seeds.
 */
export interface BoardTexture {
  /** An https image URL (PNG, JPEG or WebP), e.g. a file in Firebase Storage or Hosting. */
  url: string;
  /** `cover` (default) stretches one image over the board; `tile` repeats it. */
  mode?: 'cover' | 'tile';
  /** How strongly it shows over the wood colour, 0–1 (default 1). */
  opacity?: number;
}

/** A board's whole look: its colours and, optionally, textures over the wood and the pits. */
export interface BoardLook extends BoardColors {
  texture?: BoardTexture;
  pitTexture?: BoardTexture;
}

/** A board in the shop catalog. */
export interface BoardDef {
  id: ThemeId;
  name: string;
  /** Coins to buy it (0: free, or not sold for coins when `pro`). */
  price: number;
  /** Only with Bao Pro: can't be bought with coins, usable while Pro is active. */
  pro?: boolean;
  /**
   * False takes it off sale: nobody new can buy it, but players who own it keep using it.
   * (Deleting a board from the catalog instead turns it back into Classic for its owners.)
   */
  onSale?: boolean;
  colors: BoardColors;
  /** Over the wood: the board, its hand pits and the shop preview. */
  texture?: BoardTexture;
  /** Over the floor of every pit (the rims and seeds keep their colours). */
  pitTexture?: BoardTexture;
}

/** How a catalog board is drawn. */
export const boardLook = (b: BoardDef): BoardLook =>
  b.texture || b.pitTexture
    ? { ...b.colors, ...(b.texture && { texture: b.texture }), ...(b.pitTexture && { pitTexture: b.pitTexture }) }
    : b.colors;

/**
 * The shop's boards live in Firestore at SHOP_CONFIG (field `boards`: BoardDef[], in shop
 * order), so boards can be added, repriced or taken off sale without an app update. The app
 * and the server both read it; these are the boards until that document exists, and what a
 * bad document falls back to.
 *
 * Coin boards are a lasting coin sink for everyone, Pro players included (Pro doesn't unlock
 * them); Pro gets its own board instead.
 */
export const SHOP_CONFIG = { collection: 'config', doc: 'shop' } as const;
export const DEFAULT_BOARDS: BoardDef[] = [
  { id: 'classic', name: 'Classic', price: 0, colors: { wood: '#9A6532', woodEdge: '#6E441E', pit: '#5A3517', pitRim: '#3F240E', seed: '#F3E6C4', seedShade: '#C9B48A' } },
  { id: 'savanna', name: 'Savanna', price: 300, colors: { wood: '#C8A165', woodEdge: '#8C6A35', pit: '#7A5A2E', pitRim: '#5A4020', seed: '#FFF4D6', seedShade: '#D9C49A' } },
  { id: 'ebony', name: 'Ebony', price: 500, colors: { wood: '#2B2420', woodEdge: '#15110E', pit: '#120E0B', pitRim: '#3A302A', seed: '#E8D9B0', seedShade: '#B9A77A' } },
  { id: 'ocean', name: 'Zanzibar Sea', price: 500, colors: { wood: '#1F6F8B', woodEdge: '#144B5E', pit: '#0F3D4C', pitRim: '#0A2A35', seed: '#F7F1E3', seedShade: '#D8CDB5' } },
  { id: 'gold', name: 'Sultan’s Gold', price: 1000, colors: { wood: '#7A1F1F', woodEdge: '#4E1010', pit: '#3B0C0C', pitRim: '#D4AF37', seed: '#F5D76E', seedShade: '#B8962E' } },
  // Bao Pro's board: the app's night sky, with moonlit gold seeds.
  { id: 'baobab', name: 'Baobab Night', price: 0, pro: true, colors: { wood: '#3A2362', woodEdge: '#22133D', pit: '#1A0F33', pitRim: '#FFC93C', seed: '#FFE08A', seedShade: '#C9962E' } },
];

const COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const COLOR_KEYS: (keyof BoardColors)[] = ['wood', 'woodEdge', 'pit', 'pitRim', 'seed', 'seedShade'];

/** Texture images must be https (or a local emulator while developing). */
const TEXTURE_URL = /^(?:https:\/\/|http:\/\/(?:localhost|127\.0\.0\.1|10\.0\.2\.2)(?::\d+)?\/)[^\s]+$/;

/** What's wrong with a texture, or null if it's usable. */
export function textureProblem(raw: unknown): string | null {
  const r = raw as Partial<BoardTexture> | null | undefined;
  if (!r || typeof r !== 'object') return 'must be an object with a url';
  if (typeof r.url !== 'string' || !TEXTURE_URL.test(r.url) || r.url.length > 1000) return 'needs an https image url';
  if (r.mode !== undefined && r.mode !== 'cover' && r.mode !== 'tile') return 'mode must be cover or tile';
  if (r.opacity !== undefined && (typeof r.opacity !== 'number' || !(r.opacity >= 0 && r.opacity <= 1))) return 'opacity must be between 0 and 1';
  return null;
}

/** A usable texture, or none (a bad texture drops only the texture, not the board). */
function parseTexture(raw: unknown): BoardTexture | undefined {
  const r = raw as Partial<BoardTexture> | null | undefined;
  // Lenient: a usable url keeps the texture; an odd mode or opacity falls back to the default.
  if (!r || typeof r !== 'object' || typeof r.url !== 'string' || !TEXTURE_URL.test(r.url) || r.url.length > 1000) return undefined;
  const texture: BoardTexture = { url: r.url };
  if (r.mode === 'tile') texture.mode = 'tile';
  if (typeof r.opacity === 'number' && r.opacity >= 0 && r.opacity < 1) texture.opacity = r.opacity;
  return texture;
}

/**
 * What's wrong with a catalog board, or null if it's usable (its textures aside: a bad
 * texture only loses the texture). The admin portal shows these before saving.
 */
export function boardProblem(raw: unknown): string | null {
  const r = raw as Partial<BoardDef> | null;
  if (!r || typeof r !== 'object') return 'not a board';
  if (typeof r.id !== 'string' || !/^[a-z0-9_-]{1,40}$/.test(r.id)) return 'id must be 1–40 lowercase letters, digits, - or _';
  if (typeof r.name !== 'string' || !r.name.trim() || r.name.length > 40) return 'name must be 1–40 characters';
  if (typeof r.price !== 'number' || !Number.isInteger(r.price) || r.price < 0 || r.price > 1_000_000) return 'price must be a whole number of coins, 0–1,000,000';
  const c = r.colors as Partial<BoardColors> | undefined;
  if (!c || typeof c !== 'object') return 'colours are missing';
  const bad = COLOR_KEYS.find((k) => typeof c[k] !== 'string' || !COLOR.test(c[k]!));
  if (bad) return `colour ${bad} must be a hex colour like #9A6532`;
  return null;
}

function parseBoard(raw: unknown): BoardDef | null {
  if (boardProblem(raw)) return null;
  const r = raw as BoardDef;
  const c = r.colors;
  const board: BoardDef = { id: r.id, name: r.name.trim(), price: r.price, colors: Object.fromEntries(COLOR_KEYS.map((k) => [k, c[k]])) as unknown as BoardColors };
  const texture = parseTexture(r.texture);
  if (texture) board.texture = texture;
  const pitTexture = parseTexture(r.pitTexture);
  if (pitTexture) board.pitTexture = pitTexture;
  if (r.pro === true) board.pro = true;
  if (r.onSale === false) board.onSale = false;
  return board;
}

/**
 * Checks a whole catalog strictly, as the admin portal saves it: every board must be usable,
 * textures included, ids unique, and Classic present. Returns the problems (empty when it can
 * be saved) and the catalog as the app will read it.
 */
export function checkBoards(list: unknown): { problems: string[]; boards: BoardDef[] } {
  if (!Array.isArray(list) || list.length === 0) return { problems: ['the catalog needs at least one board'], boards: [] };
  if (list.length > 100) return { problems: ['at most 100 boards'], boards: [] };
  const problems: string[] = [];
  const seen = new Set<string>();
  list.forEach((raw, i) => {
    const label = typeof (raw as BoardDef)?.id === 'string' && (raw as BoardDef).id ? `“${(raw as BoardDef).id}”` : `board ${i + 1}`;
    const p = boardProblem(raw);
    if (p) problems.push(`${label}: ${p}`);
    const b = raw as BoardDef;
    for (const key of ['texture', 'pitTexture'] as const) {
      if (b && typeof b === 'object' && b[key] !== undefined && b[key] !== null) {
        const tp = textureProblem(b[key]);
        if (tp) problems.push(`${label}: ${key === 'texture' ? 'wood' : 'pit'} texture ${tp}`);
      }
    }
    if (b && typeof b.id === 'string') {
      if (seen.has(b.id)) problems.push(`${label}: the id is used twice`);
      seen.add(b.id);
    }
    if (b?.id === DEFAULT_THEME && (b.price !== 0 || b.pro || b.onSale === false)) problems.push(`${label}: Classic is everyone’s free board (price 0, not Pro, on sale)`);
  });
  if (!seen.has(DEFAULT_THEME)) problems.push('the catalog must keep the “classic” board (everyone owns it)');
  return { problems, boards: problems.length ? [] : parseBoards({ boards: list }) };
}

/**
 * The catalog from the shop config document. Bad entries (and repeats of an id) are left
 * out rather than failing the whole shop; Classic is always there (and always free), since
 * every player has it. With no usable boards at all, the built-in DEFAULT_BOARDS.
 */
export function parseBoards(data: unknown): BoardDef[] {
  const list = (data as { boards?: unknown } | null)?.boards;
  if (!Array.isArray(list)) return DEFAULT_BOARDS;
  const seen = new Set<string>();
  const boards: BoardDef[] = [];
  for (const raw of list) {
    const b = parseBoard(raw);
    if (!b || seen.has(b.id)) continue;
    seen.add(b.id);
    boards.push(b.id === DEFAULT_THEME ? { ...b, price: 0, pro: undefined, onSale: undefined } : b);
  }
  if (boards.length === 0) return DEFAULT_BOARDS;
  if (!seen.has(DEFAULT_THEME)) boards.unshift(DEFAULT_BOARDS[0]!);
  return boards.map((b) => JSON.parse(JSON.stringify(b)) as BoardDef);
}

export const findBoard = (boards: BoardDef[], id: unknown): BoardDef | undefined =>
  typeof id === 'string' ? boards.find((b) => b.id === id) : undefined;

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
/**
 * Coins in a coin bag sold through the app stores, read from its product id: `coins_<n>`
 * gives n coins. So a bag is added or removed in the store (and RevenueCat's coins offering)
 * alone, with no app update. Anything else isn't a coin bag (0).
 */
export function coinsForProduct(productId: string | null | undefined): number {
  const m = /^coins_(\d{1,7})$/.exec(productId ?? '');
  return m ? Number(m[1]) : 0;
}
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
