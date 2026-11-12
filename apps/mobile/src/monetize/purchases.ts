import type { PaywallOutcome, StoreItem, StoreState } from './purchases.types';

/**
 * Web: no app-store purchases (RevenueCat's paywall UI is native-only; web would
 * need RevenueCat Web Billing). Everything reports "not available".
 */
export const storeAvailable = false;
export async function configurePurchases(_uid: string): Promise<boolean> {
  return false;
}
export async function loadStore(): Promise<StoreState> {
  return { isPro: false, items: [] };
}
export function onStoreChange(_cb: (isPro: boolean) => void): () => void {
  return () => {};
}
export async function presentPaywall(): Promise<PaywallOutcome> {
  return 'unavailable';
}
export async function presentCustomerCenter(): Promise<void> {}
export async function buyCoins(_item: StoreItem): Promise<boolean> {
  return false;
}
export async function restore(): Promise<boolean> {
  return false;
}
