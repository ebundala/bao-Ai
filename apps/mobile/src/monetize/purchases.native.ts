import { coinsForProduct, COINS_OFFERING, PRO_ENTITLEMENT } from '@bao/engine';
import { Platform } from 'react-native';
import Purchases, { CustomerInfo, LOG_LEVEL, PurchasesPackage } from 'react-native-purchases';
import RevenueCatUI, { PAYWALL_RESULT } from 'react-native-purchases-ui';
import { t } from '@/i18n';
import type { PaywallOutcome, StoreItem, StoreState } from './purchases.types';

/**
 * Which RevenueCat key to use:
 * - development builds: the Test Store key if set (no store setup needed), else the platform key;
 * - release builds: only the platform key. RevenueCat deliberately crashes release builds
 *   (including TestFlight / Play test tracks) that use a Test Store key, so we refuse it here.
 */
function pickApiKey(): string | null {
  const platformKey = Platform.select({
    ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
    android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  });
  const testKey = process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY;
  const key = (__DEV__ && testKey) || platformKey || null;
  if (key && !__DEV__ && key.startsWith('test_')) {
    console.error('RevenueCat Test Store key in a release build: purchases disabled.');
    return null;
  }
  return key;
}

const apiKey = pickApiKey();
export const storeAvailable = !!apiKey;

let configured = false;
const coinPackages = new Map<string, PurchasesPackage>();

export const hasPro = (info: CustomerInfo) => info.entitlements.active[PRO_ENTITLEMENT] !== undefined;

/**
 * Configure once, with the Firebase uid as RevenueCat's app user id, so purchases
 * follow the player's account and the server can verify them.
 */
export async function configurePurchases(uid: string): Promise<boolean> {
  if (!apiKey) return false;
  if (!configured) {
    if (__DEV__) Purchases.setLogLevel(LOG_LEVEL.DEBUG);
    Purchases.configure({ apiKey, appUserID: uid });
    configured = true;
  }
  return true;
}

export async function loadStore(): Promise<StoreState> {
  if (!configured) return { isPro: false, items: [] };
  const [offerings, info] = await Promise.all([Purchases.getOfferings(), Purchases.getCustomerInfo()]);
  coinPackages.clear();
  const items: StoreItem[] = [];
  for (const pkg of offerings.all[COINS_OFFERING]?.availablePackages ?? []) {
    const coins = coinsForProduct(pkg.product.identifier);
    if (!coins) continue;
    coinPackages.set(pkg.product.identifier, pkg);
    items.push({ id: pkg.product.identifier, kind: 'coins', title: t('shop.coinPack', { n: coins }), price: pkg.product.priceString, coins });
  }
  // Smallest bag first, whatever order the offering lists them in.
  items.sort((a, b) => a.coins - b.coins);
  return { isPro: hasPro(info), items };
}

/**
 * Called whenever RevenueCat's customer info changes (purchase, restore, renewal
 * noticed on app resume, expiry). Returns an unsubscribe function.
 */
export function onStoreChange(cb: (isPro: boolean) => void): () => void {
  if (!configured) return () => {};
  const listener = (info: CustomerInfo) => cb(hasPro(info));
  Purchases.addCustomerInfoUpdateListener(listener);
  return () => {
    Purchases.removeCustomerInfoUpdateListener(listener);
  };
}

/** Shows the paywall configured for the current offering in the RevenueCat dashboard. */
export async function presentPaywall(): Promise<PaywallOutcome> {
  if (!configured) return 'unavailable';
  try {
    const result = await RevenueCatUI.presentPaywall();
    switch (result) {
      case PAYWALL_RESULT.PURCHASED:
        return 'purchased';
      case PAYWALL_RESULT.RESTORED:
        return 'restored';
      case PAYWALL_RESULT.CANCELLED:
        return 'cancelled';
      case PAYWALL_RESULT.NOT_PRESENTED:
        return 'unavailable';
      default:
        return 'error';
    }
  } catch (e) {
    console.warn('Paywall failed', e);
    return 'error';
  }
}

/** Manage subscription, restore, refunds (iOS) and cancellation surveys. Needs RevenueCat Pro plan. */
export async function presentCustomerCenter(): Promise<void> {
  if (!configured) return;
  await RevenueCatUI.presentCustomerCenter();
}

/** Returns false if the player cancelled. Coins are credited by the server webhook, not here. */
export async function buyCoins(item: StoreItem): Promise<boolean> {
  const pkg = coinPackages.get(item.id);
  if (!pkg) throw new Error(t('error.generic'));
  try {
    await Purchases.purchasePackage(pkg);
    return true;
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) return false;
    throw e;
  }
}

/** Restores purchases; returns whether Pro is active afterwards. */
export async function restore(): Promise<boolean> {
  if (!configured) return false;
  return hasPro(await Purchases.restorePurchases());
}
