/** Web: no ads. The native implementation is in ads.native.ts. */
export async function initAds(): Promise<boolean> {
  return false;
}
export async function showRewarded(): Promise<boolean> {
  return false;
}
export async function maybeShowInterstitial(_pacing: { everyGames: number; minGapMs: number }): Promise<void> {}
