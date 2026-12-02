import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

type PostHogClient = InstanceType<typeof import('posthog-react-native').default>;

/**
 * Product analytics (PostHog, EU hosting by default). Off unless
 * EXPO_PUBLIC_POSTHOG_KEY is set, and every player starts opted OUT until they
 * turn on "Share anonymous usage stats". Events never include names or chat.
 */
const key = process.env.EXPO_PUBLIC_POSTHOG_KEY;
const host = process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://eu.i.posthog.com';

export const analyticsAvailable = !!key;
let client: PostHogClient | null = null;

function posthog(): PostHogClient | null {
  if (!key) return null;
  if (!client) {
    const PostHog = (require('posthog-react-native') as typeof import('posthog-react-native')).default;
    client = new PostHog(key, {
      host,
      defaultOptIn: false,
      // PostHog's docs: on web use AsyncStorage instead of expo-file-system.
      ...(Platform.OS === 'web' ? { customStorage: AsyncStorage } : {}),
    });
  }
  return client;
}

export type AnalyticsEvent =
  | 'game finished'
  | 'online matched'
  | 'invite created'
  | 'install prompt'
  | 'install referrer'
  | 'campaign reward'
  | 'invite joined'
  | 'invite declined'
  | 'board bought'
  // Coin economy: free coins handed out, to tune the streak and ad rewards.
  | 'ad reward'
  | 'daily bonus';

export function track(event: AnalyticsEvent, props?: Record<string, string | number | boolean>) {
  posthog()?.capture(event, props);
}

export function trackScreen(path: string) {
  posthog()?.screen(path);
}

/** The anonymous Firebase uid, so one player's events group together. */
export function identify(uid: string) {
  posthog()?.identify(uid);
}

export function analyticsEnabled(): boolean {
  const c = posthog();
  return !!c && !c.optedOut;
}

export function setAnalyticsEnabled(on: boolean) {
  const c = posthog();
  if (!c) return;
  if (on) c.optIn();
  else c.optOut();
}
