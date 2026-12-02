import {
  BoardDef,
  coinsForProduct,
  DEFAULT_BOARDS,
  DEFAULT_THEME,
  findBoard,
  dailyReward,
  DEFAULT_SETTINGS,
  GameSettings,
  minStake,
  isProActive,
  PRO_LIFETIME,
  OnlineGame,
  Player,
  Profile,
  START_RATING,
  VariantId,
  Wallet,
  winnings,
} from '@bao/engine';
import { GameError } from './logic';

/** Rating change for player A after scoring `score` (1 win, 0.5 draw, 0 loss) against B. */
export function eloDelta(a: number, b: number, score: number, k = DEFAULT_SETTINGS.ratingK): number {
  const expected = 1 / (1 + 10 ** ((b - a) / 400));
  return Math.round(k * (score - expected));
}

export const ratingOf = (p: Profile | null, v: VariantId) => p?.ratings?.[v] ?? START_RATING;

export function defaultProfile(uid: string, now: number): Profile {
  // Readable default until the player picks a name.
  return { name: `Player ${uid.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase()}`, ratings: {}, stats: {}, createdAt: now };
}

export function defaultWallet(s: GameSettings = DEFAULT_SETTINGS): Wallet {
  return { coins: s.starterCoins, owned: ['classic'], equipped: 'classic', lastDaily: 0 };
}

export interface ResultUpdate {
  profiles: [Profile, Profile];
  coins: [number, number];
  ratingDelta: [number, number];
}

/** Ratings, stats and coins for both players once an online game has finished. */
export function settleGame(game: OnlineGame, profiles: [Profile, Profile], s: GameSettings = DEFAULT_SETTINGS): ResultUpdate {
  const v = game.variant;
  const score = (p: Player) => (game.winner === 'draw' ? 0.5 : game.winner === p ? 1 : 0);
  const r: [number, number] = [ratingOf(profiles[0], v), ratingOf(profiles[1], v)];
  const d0 = eloDelta(r[0], r[1], score(0), s.ratingK);
  // Zero-sum, so ratings can't drift upward over time.
  const ratingDelta: [number, number] = [d0, d0 === 0 ? 0 : -d0];
  const update = (p: Player): Profile => {
    const old = profiles[p].stats?.[v] ?? { played: 0, won: 0, drawn: 0 };
    return {
      ...profiles[p],
      ratings: { ...profiles[p].ratings, [v]: r[p] + ratingDelta[p] },
      stats: {
        ...profiles[p].stats,
        [v]: {
          played: old.played + 1,
          won: old.won + (score(p) === 1 ? 1 : 0),
          drawn: old.drawn + (score(p) === 0.5 ? 1 : 0),
        },
      },
    };
  };
  // Winner takes the pot (both stakes) less the house cut the game started with; a draw hands
  // back what each player put in (one may have covered both stakes).
  const stake = game.stake ?? 0;
  const rake = game.rake ?? DEFAULT_SETTINGS.rake;
  const coin = (p: Player) => (score(p) === 1 ? winnings(stake, rake) : score(p) === 0.5 ? (game.paid?.[p] ?? stake) : 0);
  return { profiles: [update(0), update(1)], coins: [coin(0), coin(1)], ratingDelta };
}

/** 2-20 letters, digits, spaces, _ or -; surrounding/extra spaces collapsed. */
export function validateName(raw: unknown): string {
  if (typeof raw !== 'string') throw new GameError('invalid-argument', 'Enter a name');
  const name = raw.trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 20) throw new GameError('invalid-argument', 'Names are 2 to 20 characters');
  if (!/^[\p{L}\p{N} _-]+$/u.test(name)) throw new GameError('invalid-argument', 'Use letters, numbers, spaces, _ or -');
  return name;
}

const utcDay = (ms: number) => Math.floor(ms / 86_400_000);

/** Takes a player's stake for an online game; `mine` says whose wallet it is, for the message. */
export function takeStake(wallet: Wallet, stake: number, mine: boolean): Wallet {
  if (wallet.coins < stake) {
    throw new GameError(
      'failed-precondition',
      mine ? `You need ${stake} coins to play online` : `Your opponent doesn’t have the ${stake} coins to play`,
    );
  }
  return { ...wallet, coins: wallet.coins - stake };
}

/**
 * The daily bonus, once per UTC day. Claiming on consecutive days builds a streak that pays
 * more each day (DAILY_STREAK); a missed day starts it over. Bao Pro doubles it.
 */
export function claimDaily(wallet: Wallet, now: number, s: GameSettings = DEFAULT_SETTINGS): Wallet {
  const today = utcDay(now);
  const last = utcDay(wallet.lastDaily);
  if (last === today) throw new GameError('failed-precondition', 'Come back tomorrow for more coins');
  const streak = wallet.lastDaily > 0 && last === today - 1 ? (wallet.streak ?? 0) + 1 : 1;
  const reward = dailyReward(streak, isProActive(wallet, now), s);
  return { ...wallet, coins: wallet.coins + reward, lastDaily: now, streak };
}

/** Buys a board from the shop catalog (the live one from the shop config) for coins. */
export function buyTheme(wallet: Wallet, raw: unknown, boards: BoardDef[] = DEFAULT_BOARDS): Wallet {
  const board = findBoard(boards, raw);
  if (!board) throw new GameError('invalid-argument', 'Unknown board');
  if (wallet.owned.includes(board.id)) throw new GameError('failed-precondition', 'You already own this board');
  if (board.pro) throw new GameError('failed-precondition', 'This board comes with Bao Pro');
  if (board.onSale === false) throw new GameError('failed-precondition', 'This board is no longer for sale');
  const price = board.price;
  if (wallet.coins < price) throw new GameError('failed-precondition', `You need ${price - wallet.coins} more coins`);
  return { ...wallet, coins: wallet.coins - price, owned: [...wallet.owned, board.id], equipped: board.id };
}

/**
 * Owned boards can always be used (even once off sale), the Pro board while Bao Pro is
 * active. A board must still be in the catalog: that's where its colours come from.
 */
export function equipTheme(wallet: Wallet, raw: unknown, now = Date.now(), boards: BoardDef[] = DEFAULT_BOARDS): Wallet {
  const board = findBoard(boards, raw);
  if (!board) throw new GameError('invalid-argument', 'Unknown board');
  if (board.id !== DEFAULT_THEME && !wallet.owned.includes(board.id)) {
    if (!board.pro) throw new GameError('failed-precondition', 'Buy this board first');
    if (!isProActive(wallet, now)) throw new GameError('failed-precondition', 'This board comes with Bao Pro');
  }
  return { ...wallet, equipped: board.id };
}

/**
 * When Pro lapses, the Pro board (usable only through Pro) falls back to Classic.
 * Call when reading a wallet whose proUntil may have passed.
 */
export function settleExpiredPro(wallet: Wallet, now: number): Wallet {
  if (isProActive(wallet, now) || wallet.owned.includes(wallet.equipped)) return wallet;
  return { ...wallet, equipped: DEFAULT_THEME };
}

/**
 * Reads when Pro ends from RevenueCat's v2 API list of a customer's active entitlements
 * (GET /v2/projects/{project}/customers/{id}/active_entitlements), given the id of the
 * bao_pro entitlement. Returns PRO_LIFETIME for a lifetime purchase (expires_at null), the
 * expiry for subscriptions, and null if Pro isn't active.
 */
export function proUntilFromEntitlements(body: unknown, proEntitlementId: string): number | null {
  const items = (body as { items?: { entitlement_id?: string; expires_at?: number | null }[] } | null)?.items;
  const ent = Array.isArray(items) ? items.find((i) => i?.entitlement_id === proEntitlementId) : undefined;
  if (!ent) return null;
  if (ent.expires_at === null || ent.expires_at === undefined) return PRO_LIFETIME;
  return Number.isFinite(ent.expires_at) ? ent.expires_at : null;
}

/** Ad rewards left today: regular ones, and refills (offered only when broke). */
export function adRewardsLeft(wallet: Wallet, now: number, s: GameSettings = DEFAULT_SETTINGS): { ads: number; refills: number } {
  const day = utcDay(now);
  return {
    ads: Math.max(0, s.adRewardsPerDay - (wallet.adDay === day ? (wallet.adCount ?? 0) : 0)),
    refills: Math.max(0, s.refillsPerDay - (wallet.refillDay === day ? (wallet.refillCount ?? 0) : 0)),
  };
}

/**
 * Coins for watching a rewarded ad. A player who can't afford the lowest table gets a refill
 * (a bigger reward, while refills last), so free coins go to those who need them to play;
 * anyone else gets a regular reward. The client reports the reward, so both are capped per
 * day. (Server-side verification from AdMob can replace this later.)
 */
export function claimAdReward(wallet: Wallet, now: number, s: GameSettings = DEFAULT_SETTINGS): Wallet {
  const day = utcDay(now);
  const left = adRewardsLeft(wallet, now, s);
  // Counts are kept as "used today", so a change to the daily limits applies straight away.
  const used = (limit: number, leftNow: number) => limit - leftNow + 1;
  if (wallet.coins < minStake(s) && left.refills > 0) {
    return { ...wallet, coins: wallet.coins + s.refillReward, refillDay: day, refillCount: used(s.refillsPerDay, left.refills) };
  }
  if (left.ads === 0) throw new GameError('failed-precondition', 'That’s all the ad rewards for today');
  return { ...wallet, coins: wallet.coins + s.adReward, adDay: day, adCount: used(s.adRewardsPerDay, left.ads) };
}

/** The parts of a RevenueCat webhook event we use. */
export interface PurchaseEvent {
  id: string;
  type: string;
  app_user_id: string;
  product_id?: string;
  environment?: string;
}

/**
 * Coin change for a store event: + pack size for a purchase of a coin pack,
 * - pack size when it is refunded. Everything else (e.g. remove-ads, which the
 * app reads from RevenueCat directly) changes nothing here.
 */
export function coinsForEvent(e: PurchaseEvent): number {
  const pack = coinsForProduct(e.product_id);
  if (!pack) return 0;
  if (e.type === 'NON_RENEWING_PURCHASE' || e.type === 'INITIAL_PURCHASE') return pack;
  if (e.type === 'CANCELLATION') return -pack;
  return 0;
}

export function applyCoins(wallet: Wallet, delta: number): Wallet {
  return { ...wallet, coins: Math.max(0, wallet.coins + delta) };
}
