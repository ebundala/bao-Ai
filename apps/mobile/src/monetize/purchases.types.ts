export interface StoreItem {
  id: string;
  kind: 'coins' | 'noAds';
  title: string;
  /** Localized price from the store, e.g. "TSh 2,300". */
  price: string;
  coins?: number;
}
