import type { FirebaseApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';

/** Web: the browser's default persistence (IndexedDB) keeps the session. */
export function createAuth(app: FirebaseApp): Auth {
  return getAuth(app);
}
