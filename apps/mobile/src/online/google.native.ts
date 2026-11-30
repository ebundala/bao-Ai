import { GoogleAuthProvider, type OAuthCredential } from 'firebase/auth';

// Loaded on first use, not at startup: a build without the native module (an older dev build)
// would otherwise crash on opening the profile instead of just failing this one action.
const lib = () => import('@react-native-google-signin/google-signin');

/** The OAuth "Web client" id from the Firebase project (Authentication → Google). */
const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
let configured = false;

export const googleAvailable = !!webClientId;

/**
 * Shows Google's account picker and returns a Firebase credential for the chosen account, or
 * null if the player backed out. The native sign-in gives an ID token; Firebase turns it into a
 * credential that can be linked to the anonymous account.
 */
export async function googleCredential(): Promise<OAuthCredential | null> {
  if (!webClientId) throw new Error('Google sign-in isn’t set up');
  const { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } = await lib();
  if (!configured) {
    GoogleSignin.configure({ webClientId });
    configured = true;
  }
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) return null;
    const token = res.data.idToken;
    if (!token) throw new Error('Google didn’t return an ID token');
    return GoogleAuthProvider.credential(token);
  } catch (e) {
    if (isErrorWithCode(e) && (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS)) return null;
    throw e;
  }
}

/** Forget the Google account on this device (so the next sign-in shows the picker again). */
export async function googleSignOut(): Promise<void> {
  if (configured) await (await lib()).GoogleSignin.signOut().catch(() => {});
}
