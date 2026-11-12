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

/** Document stored at queues/{variant}: at most one waiting player. */
export interface QueueTicket {
  uid: string;
  since: number;
}

/** Document at tickets/{uid}: tells a waiting player which game they were matched into. */
export interface Ticket {
  variant: VariantId;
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
  /** Rewarded-ad coins claimed today (UTC day number and count). */
  adDay?: number;
  adCount?: number;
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

/** Board themes sold for coins. Colors live in the app; prices here so the server can check them. */
export const THEMES = {
  classic: { name: 'Classic', price: 0 },
  savanna: { name: 'Savanna', price: 300 },
  ebony: { name: 'Ebony', price: 500 },
  ocean: { name: 'Zanzibar Sea', price: 500 },
  gold: { name: 'Sultan’s Gold', price: 1000 },
} as const;
export type ThemeId = keyof typeof THEMES;
export const isThemeId = (t: unknown): t is ThemeId => typeof t === 'string' && t in THEMES;

/** Coins for finishing an online game. */
export const REWARD = { win: 20, draw: 10, loss: 5 } as const;
export const DAILY_BONUS = 50;
/** Coins for watching a rewarded ad, and how many times a day. */
export const AD_REWARD = 25;
export const AD_REWARDS_PER_DAY = 5;
/** Coin packs sold through the app stores (RevenueCat product ids). */
export const COIN_PACKS: Record<string, number> = { coins_500: 500, coins_1500: 1500 };
/** RevenueCat entitlement for Bao Pro: no ads and every board unlocked. */
export const PRO_ENTITLEMENT = 'bao_pro';
/** Bao Pro store products (RevenueCat product ids). */
export const PRO_PRODUCTS = { lifetime: 'lifetime', yearly: 'yearly', monthly: 'monthly' } as const;
/** RevenueCat offering that holds the coin packs (the current offering holds Pro). */
export const COINS_OFFERING = 'coins';
/** proUntil value for the lifetime purchase (latest representable date). */
export const PRO_LIFETIME = 8_640_000_000_000_000;

export const isProActive = (w: Pick<Wallet, 'proUntil'> | null | undefined, now: number) => (w?.proUntil ?? 0) > now;
