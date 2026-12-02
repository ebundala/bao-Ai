import AsyncStorage from '@react-native-async-storage/async-storage';
import { BoardDef, BoardLook, boardLook, DEFAULT_BOARDS, DEFAULT_SETTINGS, DEFAULT_THEME, findBoard, GameSettings, isProActive, parseSettings, parseBoards, Profile, ThemeId, Wallet } from '@bao/engine';
import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { prefetchTextures } from '@/components/WoodSurface';
import { watchBoards, watchProfile, watchSettings, watchWallet } from './api';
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
  /** The profile has been read (it may not exist yet: a new player). */
  profileLoaded: boolean;
  /** False when the game server can't be reached (local play still works). */
  online: boolean;
  auth: AuthInfo | null;
  /** Call after connecting Play Games from the profile. */
  setPlayGames: (on: boolean) => void;
  /** The shop's boards (from the shop config, so boards change without an app update). */
  boards: BoardDef[];
  /** The remote game settings: stakes, rewards, leagues, timers (edited in the admin portal). */
  settings: GameSettings;
  /** The settings have arrived from the server this session (not just defaults or the saved copy). */
  settingsLive: boolean;
}

const AccountContext = createContext<Account>({
  uid: null,
  profile: null,
  wallet: null,
  walletLoaded: false,
  profileLoaded: false,
  online: false,
  auth: null,
  setPlayGames: () => {},
  boards: DEFAULT_BOARDS,
  settings: DEFAULT_SETTINGS,
  settingsLive: false,
});

/** The last catalog seen, so boards added since the app shipped still draw while offline. */
const BOARDS_KEY = 'bao.boards';
/** The last settings seen, so an offline start shows the same tables and rewards. */
const SETTINGS_KEY = 'bao.settings';

/** Signs in anonymously in the background and keeps the player's profile and wallet live. */
export function AccountProvider({ children }: { children: ReactNode }) {
  const [uid, setUid] = useState<string | null>(null);
  const [online, setOnline] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [walletLoaded, setWalletLoaded] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [auth, setAuth] = useState<AuthInfo | null>(null);
  const [playGames, setPlayGames] = useState(false);
  const [boards, setBoards] = useState<BoardDef[]>(DEFAULT_BOARDS);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [settingsLive, setSettingsLive] = useState(false);

  useEffect(() => {
    let live = false;
    AsyncStorage.getItem(SETTINGS_KEY).then(
      (saved) => {
        if (saved && !live) setSettings(parseSettings(JSON.parse(saved)));
      },
      () => {},
    );
    if (!online) return;
    return watchSettings((s) => {
      live = true;
      setSettings(s);
      setSettingsLive(true);
      AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(s)).catch(() => {});
    });
  }, [online]);

  useEffect(() => {
    let live = false;
    AsyncStorage.getItem(BOARDS_KEY).then(
      (saved) => {
        if (saved && !live) setBoards(parseBoards(JSON.parse(saved)));
      },
      () => {},
    );
    if (!online) return;
    return watchBoards((b) => {
      live = true;
      setBoards(b);
      prefetchTextures(b.map(boardLook));
      AsyncStorage.setItem(BOARDS_KEY, JSON.stringify({ boards: b })).catch(() => {});
    });
  }, [online]);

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
            setProfileLoaded(false);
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
    const a = watchProfile(uid, (p) => {
      setProfile(p);
      setProfileLoaded(true);
    });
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
        profileLoaded,
        online,
        auth: auth && { ...auth, playGames },
        setPlayGames,
        boards,
        settings,
        settingsLive,
      }}>{children}</AccountContext.Provider>;
}

export const useAccount = () => useContext(AccountContext);

/** The remote game settings (defaults until they've loaded). */
export const useSettings = () => useContext(AccountContext).settings;

/**
 * The board in use. Shows as Classic once Pro has lapsed (the Pro board), or when the board
 * has been removed from the catalog.
 */
export const equippedTheme = (w: Wallet | null, boards: BoardDef[]): ThemeId => {
  if (!w) return DEFAULT_THEME;
  const board = findBoard(boards, w.equipped);
  if (!board) return DEFAULT_THEME;
  return w.owned.includes(board.id) || (board.pro && isProActive(w, Date.now())) ? board.id : DEFAULT_THEME;
};

/** Lets the shop preview a board the player doesn't own yet. */
export const BoardColorsOverride = createContext<BoardLook | null>(null);

/** Colors of the board the player has equipped (or the one being previewed). */
export function useBoardColors(): BoardLook {
  const { wallet, boards } = useAccount();
  const override = useContext(BoardColorsOverride);
  const board = findBoard(boards, equippedTheme(wallet, boards)) ?? DEFAULT_BOARDS[0]!;
  const look = useMemo(() => boardLook(board), [board]);
  return override ?? look;
}
