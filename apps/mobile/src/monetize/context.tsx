import { isProActive } from '@bao/engine';
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { t } from '@/i18n';
import { track } from '@/monitoring/analytics';
import { useAccount } from '@/online/account';
import { claimAdReward, refreshPro } from '@/online/api';
import { addNews } from '@/online/news';
import { initAds, maybeShowInterstitial, showRewarded } from './ads';
import {
  buyCoins as buyCoinsInStore,
  configurePurchases,
  loadStore,
  onStoreChange,
  presentCustomerCenter,
  presentPaywall,
  restore as restoreInStore,
  storeAvailable,
} from './purchases';
import type { StoreItem } from './purchases.types';

interface Monetize {
  /** Rewarded ads can be shown (development/store build, consent given). */
  adsReady: boolean;
  /** RevenueCat is configured on this device (paywall, restore, coin packs). */
  storeAvailable: boolean;
  /** Bao Pro is active: no interstitial ads, every board unlocked. */
  isPro: boolean;
  /** Coin packs with store prices. */
  items: StoreItem[];
  goPro: () => Promise<string | null>;
  manageSubscription: () => Promise<void>;
  watchAdForCoins: () => Promise<string>;
  buyCoins: (item: StoreItem) => Promise<string | null>;
  restore: () => Promise<string>;
  /** Call when a finished game is left; may show an interstitial (never for Pro). */
  afterGame: () => void;
}

const MonetizeContext = createContext<Monetize>({
  adsReady: false,
  storeAvailable: false,
  isPro: false,
  items: [],
  goPro: async () => null,
  manageSubscription: async () => {},
  watchAdForCoins: async () => '',
  buyCoins: async () => null,
  restore: async () => '',
  afterGame: () => {},
});

export function MonetizeProvider({ children }: { children: ReactNode }) {
  const { uid, wallet, settings } = useAccount();
  const [adsReady, setAdsReady] = useState(false);
  const [storePro, setStorePro] = useState(false);
  const [items, setItems] = useState<StoreItem[]>([]);
  const syncing = useRef(false);

  // Pro if this device's store says so, or the server has verified it (e.g. bought on another phone).
  const serverPro = isProActive(wallet, Date.now());
  const isPro = storePro || serverPro;

  useEffect(() => {
    initAds().then(setAdsReady);
  }, []);

  useEffect(() => {
    if (!uid) return;
    let unsubscribe = () => {};
    configurePurchases(uid)
      .then((ok) => (ok ? loadStore() : null))
      .then((store) => {
        if (!store) return;
        setItems(store.items);
        setStorePro(store.isPro);
        unsubscribe = onStoreChange(setStorePro);
      })
      .catch((e) => console.warn('Store unavailable', e));
    return () => unsubscribe();
  }, [uid]);

  /** Ask the server to verify Pro with RevenueCat (it never trusts the app's word). */
  const syncPro = useCallback(() => {
    if (syncing.current) return;
    syncing.current = true;
    refreshPro({})
      .catch((e) => console.warn('Pro sync failed', e))
      .finally(() => (syncing.current = false));
  }, []);

  // The store knows about a purchase or renewal the server hasn't seen yet.
  useEffect(() => {
    if (uid && storePro && !serverPro) syncPro();
  }, [uid, storePro, serverPro, syncPro]);

  const goPro = useCallback(async () => {
    const outcome = await presentPaywall();
    if (outcome === 'purchased' || outcome === 'restored') {
      setStorePro(true);
      syncPro();
      const text = t(outcome === 'purchased' ? 'pro.welcome' : 'pro.restored');
      addNews('pro', text);
      return text;
    }
    if (outcome === 'unavailable' || outcome === 'error') return t('pro.unavailable');
    return null;
  }, [syncPro]);

  const manageSubscription = useCallback(async () => {
    await presentCustomerCenter();
    syncPro();
  }, [syncPro]);

  const watchAdForCoins = useCallback(async () => {
    if (!(await showRewarded())) return t('shop.adClosed');
    const { coins, reward, refill = false, left, refillsLeft } = await claimAdReward({});
    // A broke player's ad is a refill (shown as such); otherwise a regular reward.
    track('ad reward', { reward, refill, left, refillsLeft });
    const text = refill
      ? t('shop.refillReward', { reward, coins })
      : t(left === 1 ? 'shop.adRewardOne' : left === 0 ? 'shop.adRewardLast' : 'shop.adReward', { reward, coins, left });
    addNews('coins', text);
    return text;
  }, []);

  const buyCoins = useCallback(async (item: StoreItem) => {
    if (!(await buyCoinsInStore(item))) return null;
    const text = t('shop.thanksCoins', { n: item.coins });
    addNews('coins', text);
    return text;
  }, []);

  const restore = useCallback(async () => {
    const pro = await restoreInStore();
    setStorePro(pro);
    if (pro) syncPro();
    return t(pro ? 'pro.restored' : 'shop.nothingToRestore');
  }, [syncPro]);

  const { adsEveryGames, adsMinGapMinutes } = settings;
  const afterGame = useCallback(() => {
    if (!isPro) maybeShowInterstitial({ everyGames: adsEveryGames, minGapMs: adsMinGapMinutes * 60_000 });
  }, [isPro, adsEveryGames, adsMinGapMinutes]);

  return (
    <MonetizeContext.Provider
      value={{ adsReady, storeAvailable, isPro, items, goPro, manageSubscription, watchAdForCoins, buyCoins, restore, afterGame }}
    >
      {children}
    </MonetizeContext.Provider>
  );
}

export const useMonetize = () => useContext(MonetizeContext);
