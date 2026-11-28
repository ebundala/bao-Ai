import { getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, connectAuthEmulator, signInAnonymously } from 'firebase/auth';
import { connectFirestoreEmulator, Firestore, getFirestore, initializeFirestore } from 'firebase/firestore';
import { connectFunctionsEmulator, Functions, getFunctions } from 'firebase/functions';
import { Platform } from 'react-native';
import { createAuth } from './auth';

/**
 * Config comes from EXPO_PUBLIC_FIREBASE_* env vars (see apps/mobile/.env.example).
 * Without them the app talks to the local emulators under the offline
 * "demo-bao" project, so online play works in development with no account.
 */
const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? 'demo-key',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? 'demo-bao',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const REGION = 'europe-west1';
export const usingEmulators = process.env.EXPO_PUBLIC_USE_EMULATORS === '1' || config.projectId.startsWith('demo-');

/** On a physical phone set EXPO_PUBLIC_EMULATOR_HOST to your computer's LAN IP. */
const emulatorHost =
  process.env.EXPO_PUBLIC_EMULATOR_HOST ?? (Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1');

/**
 * Emulators published over HTTPS behind a reverse proxy (scripts/remote-emulators.sh), e.g.
 * "shopcare.store" → auth--bao.shopcare.store, fs--bao.shopcare.store, fn--bao.shopcare.store.
 * Works on phones without plain-http exceptions.
 */
export const emulatorDomain = process.env.EXPO_PUBLIC_EMULATOR_HTTPS_DOMAIN || null;

interface Services {
  auth: Auth;
  db: Firestore;
  fns: Functions;
}
let services: Services | null = null;

export function firebase(): Services {
  if (services) return services;
  const app = getApps().length ? getApp() : initializeApp(config);
  const auth = createAuth(app);
  let db: Firestore;
  let fns: Functions;
  if (usingEmulators && emulatorDomain) {
    connectAuthEmulator(auth, `https://auth--bao.${emulatorDomain}`, { disableWarnings: true });
    // connectFirestoreEmulator always uses plain http; point the client at the proxy over TLS instead.
    db = initializeFirestore(app, { host: `fs--bao.${emulatorDomain}`, ssl: true });
    // A custom domain: callables go to https://fn--bao.<domain>/<name>; the proxy adds /<project>/<region>.
    fns = getFunctions(app, `https://fn--bao.${emulatorDomain}`);
  } else {
    db = getFirestore(app);
    fns = getFunctions(app, REGION);
    if (usingEmulators) {
      connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
      connectFirestoreEmulator(db, emulatorHost, 8080);
      connectFunctionsEmulator(fns, emulatorHost, 5001);
    }
  }
  services = { auth, db, fns };
  return services;
}

let signingIn: Promise<string> | null = null;

/**
 * Signs in anonymously the first time; later launches reuse the saved session. Callers share
 * one sign-in: on a new device several screens ask at once, and separate anonymous sign-ins
 * would each make a new account (a player could join a game as one and watch it as another).
 */
export function ensureSignedIn(): Promise<string> {
  const { auth } = firebase();
  if (auth.currentUser) return Promise.resolve(auth.currentUser.uid);
  signingIn ??= (async () => {
    await auth.authStateReady();
    if (auth.currentUser) return auth.currentUser.uid;
    const { user } = await signInAnonymously(auth);
    return user.uid;
  })().finally(() => {
    signingIn = null;
  });
  return signingIn;
}
