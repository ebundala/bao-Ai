import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

type AdsModule = typeof import('react-native-google-mobile-ads');

/** Expo Go doesn't contain the AdMob native module, so ads only run in development/store builds. */
const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

let mod: AdsModule | null = null;
let ready = false;

function ads(): AdsModule | null {
  if (inExpoGo) return null;
  if (!mod) {
    try {
      // Loaded lazily so Expo Go never touches the native module.
      mod = require('react-native-google-mobile-ads') as AdsModule;
    } catch {
      return null;
    }
  }
  return mod;
}

/** Real ad unit ids come from env; without them Google's test ads are shown. */
function unitId(m: AdsModule, kind: 'rewarded' | 'interstitial'): string {
  const env =
    kind === 'rewarded'
      ? Platform.select({
          ios: process.env.EXPO_PUBLIC_ADMOB_REWARDED_IOS,
          android: process.env.EXPO_PUBLIC_ADMOB_REWARDED_ANDROID,
        })
      : Platform.select({
          ios: process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_IOS,
          android: process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ANDROID,
        });
  return env || (kind === 'rewarded' ? m.TestIds.REWARDED : m.TestIds.INTERSTITIAL);
}

/** Ask for consent where required (EEA/UK), then start the SDK. */
export async function initAds(): Promise<boolean> {
  const m = ads();
  if (!m || ready) return ready;
  try {
    const consent = await m.AdsConsent.gatherConsent();
    if (!consent.canRequestAds) return false;
    await m.default().initialize();
    ready = true;
    preloadInterstitial();
  } catch (e) {
    console.warn('Ads unavailable', e);
  }
  return ready;
}

/** Shows a rewarded ad; resolves true only if the player earned the reward. */
export function showRewarded(): Promise<boolean> {
  const m = ads();
  if (!m || !ready) return Promise.resolve(false);
  return new Promise((resolve) => {
    const ad = m.RewardedAd.createForAdRequest(unitId(m, 'rewarded'));
    let earned = false;
    const subs: (() => void)[] = [];
    const done = (v: boolean) => {
      subs.forEach((u) => u());
      resolve(v);
    };
    subs.push(ad.addAdEventListener(m.RewardedAdEventType.LOADED, () => ad.show().catch(() => done(false))));
    subs.push(ad.addAdEventListener(m.RewardedAdEventType.EARNED_REWARD, () => (earned = true)));
    subs.push(ad.addAdEventListener(m.AdEventType.CLOSED, () => done(earned)));
    subs.push(ad.addAdEventListener(m.AdEventType.ERROR, () => done(false)));
    ad.load();
  });
}

// Interstitials: at most one every 3rd finished game, and never within 3 minutes of the last.
const EVERY_N_GAMES = 3;
const MIN_GAP_MS = 3 * 60_000;
let gamesSinceAd = 0;
let lastShown = 0;
let interstitial: ReturnType<AdsModule['InterstitialAd']['createForAdRequest']> | null = null;
let interstitialLoaded = false;

function preloadInterstitial() {
  const m = ads();
  if (!m || !ready) return;
  interstitial = m.InterstitialAd.createForAdRequest(unitId(m, 'interstitial'));
  interstitialLoaded = false;
  interstitial.addAdEventListener(m.AdEventType.LOADED, () => (interstitialLoaded = true));
  interstitial.addAdEventListener(m.AdEventType.CLOSED, preloadInterstitial);
  interstitial.load();
}

/** Call after a game has finished (never during play). */
export async function maybeShowInterstitial(): Promise<void> {
  gamesSinceAd++;
  if (!interstitial || !interstitialLoaded) return;
  if (gamesSinceAd < EVERY_N_GAMES || Date.now() - lastShown < MIN_GAP_MS) return;
  gamesSinceAd = 0;
  lastShown = Date.now();
  await interstitial.show().catch(() => {});
}
