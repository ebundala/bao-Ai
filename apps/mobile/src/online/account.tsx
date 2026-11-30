import { isProActive, Profile, ThemeId, THEMES, Wallet } from '@bao/engine';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { BOARD_COLORS, BoardColors } from '@/game/themes';
import { watchProfile, watchWallet } from './api';
import { identify } from '@/monitoring/analytics';
import { setCrashUser } from '@/monitoring/sentry';
import { onIdTokenChanged } from 'firebase/auth';
import { ensureSignedIn, firebase } from './firebase';
import { connectPlayGames, isFreshGuest, playGamesAvailable } from './playGames';

/** Who's signed in: a guest (anonymous) or a player with a linked Google account. */
export interface AuthInfo {
  anonymous: boolean;
  email: string | null;
  /** Play Games is connected to this account (Android). */
  playGames: boolean;
}

interface Account {
  uid: string | null;
  profile: Profile | null;
  wallet: Wallet | null;
  /** The wallet has been read (null `wallet` then means a new player with none saved yet). */
  walletLoaded: boolean;
  /** False when the game server can't be reached (local play still works). */
  online: boolean;
  auth: AuthInfo | null;
  /** Call after connecting Play Games from the profile. */
  setPlayGames: (on: boolean) => void;
}

const AccountContext = createContext<Account>({ uid: null, profile: null, wallet: null, walletLoaded: false, online: false, auth: null, setPlayGames: () => {} });

/** Signs in anonymously in the background and keeps the player's profile and wallet live. */
export function AccountProvider({ children }: { children: ReactNode }) {
  const [uid, setUid] = useState<string | null>(null);
  const [online, setOnline] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [walletLoaded, setWalletLoaded] = useState(false);
  const [auth, setAuth] = useState<AuthInfo | null>(null);
  const [playGames, setPlayGames] = useState(false);

  // Follow the signed-in user: the first (anonymous) sign-in, linking Google (a fresh token),
  // switching to an existing Google account (a new uid) and signing out (a new guest).
  useEffect(() => {
    let unsubscribe = () => {};
    let current: string | null = null;
    ensureSignedIn().then(
      () => {
        setOnline(true);
        unsubscribe = onIdTokenChanged(firebase().auth, (user) => {
          if (!user) {
            // Signed out: carry on as a new guest.
            ensureSignedIn().catch(() => setOnline(false));
            return;
          }
          if (current !== user.uid) {
            current = user.uid;
            setUid(user.uid);
            setWalletLoaded(false);
            identify(user.uid);
            setCrashUser(user.uid);
          }
          const google = user.providerData.find((p) => p.providerId === 'google.com');
          setAuth({ anonymous: !google, email: google?.email ?? user.email ?? null, playGames: false });
        });
      },
      () => setOnline(false),
    );
    return () => unsubscribe();
  }, []);

  // Android: Play Games signs players in by itself; link it quietly at launch. On a new phone
  // (a fresh guest) this switches straight to the player's existing account.
  useEffect(() => {
    if (!online || !playGamesAvailable) return;
    connectPlayGames(false, isFreshGuest).then(
      (r) => setPlayGames(r === 'linked' || r === 'switched'),
      () => {},
    );
  }, [online]);

  useEffect(() => {
    if (!uid) return;
    const a = watchProfile(uid, setProfile);
    const b = watchWallet(uid, (w) => {
      setWallet(w);
      setWalletLoaded(true);
    });
    return () => {
      a();
      b();
    };
  }, [uid]);

  return <AccountContext.Provider value={{
        uid,
        profile,
        wallet,
        walletLoaded,
        online,
        auth: auth && { ...auth, playGames },
        setPlayGames,
      }}>{children}</AccountContext.Provider>;
}

export const useAccount = () => useContext(AccountContext);

/** The board in use. The Pro board shows as Classic once Pro has lapsed. */
export const equippedTheme = (w: Wallet | null): ThemeId => {
  if (!w) return 'classic';
  return w.owned.includes(w.equipped) || (THEMES[w.equipped]?.pro && isProActive(w, Date.now())) ? w.equipped : 'classic';
};

/** Lets the shop preview a board the player doesn't own yet. */
export const BoardColorsOverride = createContext<BoardColors | null>(null);

/** Colors of the board the player has equipped (or the one being previewed). */
export function useBoardColors(): BoardColors {
  const { wallet } = useAccount();
  return useContext(BoardColorsOverride) ?? BOARD_COLORS[equippedTheme(wallet)];
}
