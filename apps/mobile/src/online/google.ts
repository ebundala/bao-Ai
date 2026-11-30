import { GoogleAuthProvider, linkWithPopup, type OAuthCredential } from 'firebase/auth';
import { firebase } from './firebase';

/** Web: Firebase's own Google popup, no extra setup. */
export const googleAvailable = true;

/**
 * Web can't get a Google credential without signing in, so this links straight away through
 * Firebase's popup (linkAccount then finds the account already linked). Returns null if the
 * popup was closed; a conflict error carries the credential, as on phones.
 */
export async function googleCredential(): Promise<OAuthCredential | null> {
  const user = firebase().auth.currentUser;
  if (!user) throw new Error('Not signed in');
  try {
    const res = await linkWithPopup(user, new GoogleAuthProvider());
    return GoogleAuthProvider.credentialFromResult(res);
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null;
    throw e;
  }
}

export async function googleSignOut(): Promise<void> {}
