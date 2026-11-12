import type { StoreItem } from './purchases.types';

/** Web: app-store purchases aren't available (RevenueCat web billing isn't set up). */
export async function configurePurchases(_uid: string): Promise<boolean> {
  return false;
}
export async function loadStore(): Promise<{ items: StoreItem[]; adsRemoved: boolean }> {
  return { items: [], adsRemoved: false };
}
export async function buy(_item: StoreItem): Promise<{ adsRemoved: boolean } | null> {
  return null;
}
export async function restore(): Promise<{ adsRemoved: boolean }> {
  return { adsRemoved: false };
}
