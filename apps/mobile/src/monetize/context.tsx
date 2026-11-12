import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { useAccount } from '@/online/account';
import { claimAdReward } from '@/online/api';
import { initAds, maybeShowInterstitial, showRewarded } from './ads';
import { buy as buyItem, configurePurchases, loadStore, restore as restorePurchases } from './purchases';
import type { StoreItem } from './purchases.types';

interface Monetize {
  /** Rewarded ads can be shown (development/store build, consent given). */
  adsReady: boolean;
  /** The player bought "Remove ads": no interstitials (rewarded ads stay opt-in). */
  adsRemoved: boolean;
  /** Coin packs and remove-ads, with store prices. Empty until RevenueCat is set up. */
  items: StoreItem[];
  watchAdForCoins: () => Promise<string>;
  buy: (item: StoreItem) => Promise<string | null>;
  restore: () => Promise<string>;
  /** Call when a finished game is left; may show an interstitial. */
  afterGame: () => void;
}

const MonetizeContext = createContext<Monetize>({
  adsReady: false,
  adsRemoved: false,
  items: [],
  watchAdForCoins: async () => '',
  buy: async () => null,
  restore: async () => '',
  afterGame: () => {},
});

export function MonetizeProvider({ children }: { children: ReactNode }) {
  const { uid } = useAccount();
  const [adsReady, setAdsReady] = useState(false);
  const [adsRemoved, setAdsRemoved] = useState(false);
  const [items, setItems] = useState<StoreItem[]>([]);

  useEffect(() => {
    initAds().then(setAdsReady);
  }, []);

  useEffect(() => {
    if (!uid) return;
    configurePurchases(uid)
      .then((ok) => (ok ? loadStore() : null))
      .then((store) => {
        if (!store) return;
        setItems(store.items);
        setAdsRemoved(store.adsRemoved);
      })
      .catch((e) => console.warn('Store unavailable', e));
  }, [uid]);

  const watchAdForCoins = useCallback(async () => {
    if (!(await showRewarded())) return 'No coins this time: the ad was closed early.';
    const { coins, left } = await claimAdReward({});
    return `+25 coins! You have ${coins}. ${left} more ad rewards today.`;
  }, []);

  const buy = useCallback(async (item: StoreItem) => {
    const res = await buyItem(item);
    if (!res) return null;
    setAdsRemoved(res.adsRemoved);
    return item.kind === 'noAds' ? 'Ads removed. Thank you!' : `Thanks! ${item.coins} coins are on their way.`;
  }, []);

  const restore = useCallback(async () => {
    const res = await restorePurchases();
    setAdsRemoved(res.adsRemoved);
    return res.adsRemoved ? 'Remove ads restored.' : 'No purchases to restore.';
  }, []);

  const afterGame = useCallback(() => {
    if (!adsRemoved) maybeShowInterstitial();
  }, [adsRemoved]);

  return (
    <MonetizeContext.Provider value={{ adsReady, adsRemoved, items, watchAdForCoins, buy, restore, afterGame }}>
      {children}
    </MonetizeContext.Provider>
  );
}

export const useMonetize = () => useContext(MonetizeContext);
