/** Shared setup for the emulator tests: signed-in players with their own SDK instances. */
import { deleteApp, FirebaseApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { afterAll } from 'vitest';

const apps: FirebaseApp[] = [];

export async function player(name: string) {
  const app = initializeApp({ projectId: 'demo-bao', apiKey: 'demo-key' }, name);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  const fns = getFunctions(app, 'europe-west1');
  connectFunctionsEmulator(fns, '127.0.0.1', 5001);
  const { user } = await signInAnonymously(auth);
  const call = <T = any>(fn: string, data: unknown) => httpsCallable<unknown, T>(fns, fn)(data).then((r) => r.data);
  return { uid: user.uid, db, call };
}

export const errorCode = (p: Promise<unknown>) =>
  p.then(
    () => 'ok',
    (e: { code?: string }) => e.code ?? String(e),
  );

afterAll(async () => {
  await Promise.all(apps.map((a) => deleteApp(a)));
});
