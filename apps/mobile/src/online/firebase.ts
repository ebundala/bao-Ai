import { getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, connectAuthEmulator, signInAnonymously } from 'firebase/auth';
import { connectFirestoreEmulator, Firestore, getFirestore } from 'firebase/firestore';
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
  const db = getFirestore(app);
  const fns = getFunctions(app, REGION);
  if (usingEmulators) {
    connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, emulatorHost, 8080);
    connectFunctionsEmulator(fns, emulatorHost, 5001);
  }
  services = { auth, db, fns };
  return services;
}

/** Signs in anonymously the first time; later launches reuse the saved session. */
export async function ensureSignedIn(): Promise<string> {
  const { auth } = firebase();
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser.uid;
  const { user } = await signInAnonymously(auth);
  return user.uid;
}
