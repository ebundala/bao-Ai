import { signInWithCustomToken } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { Platform } from 'react-native';
import { PlayGames } from '../../modules/play-games/src';
import { playGamesSignIn } from './api';
import { firebase } from './firebase';

const appId = process.env.EXPO_PUBLIC_PGS_APP_ID;
const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

/** Android builds with the module, a games App ID and the OAuth web client configured. */
export const playGamesAvailable = Platform.OS === 'android' && !!PlayGames && !!appId && !!webClientId;

export type PlayGamesResult =
  /** Linked to (or already the) current account. */
  | 'linked'
  /** Signed in as the account this Play Games player already had. */
  | 'switched'
  /** Belongs to another account, and switching was declined. */
  | 'declined'
  /** Not signed in to Play Games (or the player closed the prompt). */
  | 'signed-out'
  | 'unavailable';

/**
 * Connects Play Games to the player's Bao account. `prompt` shows Play Games' sign-in if the
 * automatic one didn't happen; `canSwitch` decides whether to move to the account this Play
 * Games player already has (leaving the current guest account behind).
 */
export async function connectPlayGames(prompt: boolean, canSwitch: () => Promise<boolean>): Promise<PlayGamesResult> {
  if (!playGamesAvailable || !PlayGames) return 'unavailable';
  PlayGames.initialize();
  let ok = await PlayGames.isAuthenticated();
  if (!ok && prompt) ok = await PlayGames.signIn();
  if (!ok) return 'signed-out';
  const code = await PlayGames.serverAuthCode(webClientId!);
  const res = await playGamesSignIn({ code });
  if (res.linked) return 'linked';
  if (!(await canSwitch())) return 'declined';
  await signInWithCustomToken(firebase().auth, res.token);
  return 'switched';
}

/**
 * A guest with nothing to lose (no online games, no boards bought): safe to switch to the
 * player's existing account without asking, as on a freshly installed phone.
 */
export async function isFreshGuest(): Promise<boolean> {
  const { auth, db } = firebase();
  const user = auth.currentUser;
  if (!user?.isAnonymous) return false;
  const [profile, wallet] = await Promise.all([getDoc(doc(db, 'profiles', user.uid)), getDoc(doc(db, 'wallets', user.uid))]);
  const played = Object.keys((profile.data()?.stats as object | undefined) ?? {}).length > 0;
  const bought = ((wallet.data()?.owned as string[] | undefined) ?? []).length > 1;
  return !played && !bought;
}
