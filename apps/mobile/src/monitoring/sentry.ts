import * as Sentry from '@sentry/react-native';

/** Crash reporting. Off unless EXPO_PUBLIC_SENTRY_DSN is set; never in development. */
const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    enabled: !__DEV__,
    // Players are anonymous; don't attach IP addresses or other personal data.
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
  });
}

export function setCrashUser(uid: string) {
  if (dsn) Sentry.setUser({ id: uid });
}

export { Sentry };
