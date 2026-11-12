import { COIN_PACKS, NO_ADS_ENTITLEMENT } from '@bao/engine';
import { Platform } from 'react-native';
import Purchases, { CustomerInfo, PurchasesPackage } from 'react-native-purchases';
import { t } from '@/i18n';
import type { StoreItem } from './purchases.types';

/** RevenueCat public SDK keys. Without one, purchases stay switched off. */
const apiKey = Platform.select({
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
});

/** Product id of the one-time purchase that unlocks the no_ads entitlement. */
const REMOVE_ADS_PRODUCT = 'remove_ads';

let configured = false;
const packages = new Map<string, PurchasesPackage>();

const hasNoAds = (info: CustomerInfo) => info.entitlements.active[NO_ADS_ENTITLEMENT] !== undefined;

/** RevenueCat's user id is the Firebase uid, so the server can credit coin packs to the right wallet. */
export async function configurePurchases(uid: string): Promise<boolean> {
  if (!apiKey) return false;
  if (!configured) {
    Purchases.configure({ apiKey, appUserID: uid });
    configured = true;
  }
  return true;
}

export async function loadStore(): Promise<{ items: StoreItem[]; adsRemoved: boolean }> {
  if (!configured) return { items: [], adsRemoved: false };
  const [offerings, info] = await Promise.all([Purchases.getOfferings(), Purchases.getCustomerInfo()]);
  packages.clear();
  const items: StoreItem[] = [];
  for (const pkg of offerings.current?.availablePackages ?? []) {
    const id = pkg.product.identifier;
    const coins = COIN_PACKS[id];
    if (!coins && id !== REMOVE_ADS_PRODUCT) continue;
    packages.set(id, pkg);
    items.push({
      id,
      kind: coins ? 'coins' : 'noAds',
      title: coins ? t('shop.coinPack', { n: coins }) : t('shop.removeAds'),
      price: pkg.product.priceString,
      coins,
    });
  }
  return { items, adsRemoved: hasNoAds(info) };
}

/** Returns null if the player cancelled. Coins arrive via the server webhook, not here. */
export async function buy(item: StoreItem): Promise<{ adsRemoved: boolean } | null> {
  const pkg = packages.get(item.id);
  if (!pkg) throw new Error('This item isn’t available right now');
  try {
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    return { adsRemoved: hasNoAds(customerInfo) };
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) return null;
    throw e;
  }
}

export async function restore(): Promise<{ adsRemoved: boolean }> {
  if (!configured) return { adsRemoved: false };
  return { adsRemoved: hasNoAds(await Purchases.restorePurchases()) };
}
