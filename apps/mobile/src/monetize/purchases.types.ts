export interface StoreItem {
  id: string;
  kind: 'coins';
  title: string;
  /** Localized price from the store, e.g. "TSh 2,300". */
  price: string;
  coins: number;
}

/** What the store knows about the player. */
export interface StoreState {
  /** The bao_pro entitlement is active (lifetime, yearly or monthly). */
  isPro: boolean;
  /** Coin packs from the "coins" offering. */
  items: StoreItem[];
}

export type PaywallOutcome = 'purchased' | 'restored' | 'cancelled' | 'unavailable' | 'error';
