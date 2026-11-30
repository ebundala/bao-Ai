import { type AuthCredential, GoogleAuthProvider, linkWithCredential, signInWithCredential, signOut } from 'firebase/auth';
import { firebase } from './firebase';
import { googleCredential, googleSignOut } from './google';

export { googleAvailable } from './google';

export type LinkResult =
  | { kind: 'linked' }
  | { kind: 'cancelled' }
  /** The Google account already belongs to another Bao account (e.g. from an old phone). */
  | { kind: 'taken'; credential: AuthCredential };

const taken = (e: unknown) => (e as { code?: string }).code === 'auth/credential-already-in-use';

/**
 * Links a Google account to the player's current (anonymous) account. The uid stays the same,
 * so coins, boards, ratings and friends carry over and can be recovered on another phone by
 * signing in with Google.
 */
export async function linkGoogle(): Promise<LinkResult> {
  const { auth } = firebase();
  const user = auth.currentUser;
  if (!user) throw new Error('Not signed in');
  let credential;
  try {
    credential = await googleCredential();
  } catch (e) {
    // Web links inside the popup, so a conflict surfaces here.
    if (taken(e)) return { kind: 'taken', credential: GoogleAuthProvider.credentialFromError(e as never)! };
    throw e;
  }
  if (!credential) return { kind: 'cancelled' };
  if (!user.providerData.some((p) => p.providerId === 'google.com')) {
    try {
      await linkWithCredential(user, credential);
    } catch (e) {
      if (taken(e)) return { kind: 'taken', credential: GoogleAuthProvider.credentialFromError(e as never) ?? credential };
      throw e;
    }
  }
  // A fresh token tells the app (onIdTokenChanged) that the account now has Google.
  await user.getIdToken(true);
  return { kind: 'linked' };
}

/**
 * Switches to the Bao account that owns this Google account. The guest account on this phone
 * is left behind (its coins and boards don't move).
 */
export async function switchToGoogle(credential: AuthCredential): Promise<void> {
  await signInWithCredential(firebase().auth, credential);
}

/** Signs out; the app then starts a new guest account (sign in with Google to come back). */
export async function signOutAccount(): Promise<void> {
  await googleSignOut();
  await signOut(firebase().auth);
}
