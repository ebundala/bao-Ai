import { isProActive, Profile, ThemeId, THEMES, Wallet } from '@bao/engine';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { BOARD_COLORS, BoardColors } from '@/game/themes';
import { watchProfile, watchWallet } from './api';
import { identify } from '@/monitoring/analytics';
import { setCrashUser } from '@/monitoring/sentry';
import { ensureSignedIn } from './firebase';

interface Account {
  uid: string | null;
  profile: Profile | null;
  wallet: Wallet | null;
  /** The wallet has been read (null `wallet` then means a new player with none saved yet). */
  walletLoaded: boolean;
  /** False when the game server can't be reached (local play still works). */
  online: boolean;
}

const AccountContext = createContext<Account>({ uid: null, profile: null, wallet: null, walletLoaded: false, online: false });

/** Signs in anonymously in the background and keeps the player's profile and wallet live. */
export function AccountProvider({ children }: { children: ReactNode }) {
  const [uid, setUid] = useState<string | null>(null);
  const [online, setOnline] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [walletLoaded, setWalletLoaded] = useState(false);

  useEffect(() => {
    ensureSignedIn().then(
      (id) => {
        setUid(id);
        setOnline(true);
        identify(id);
        setCrashUser(id);
      },
      () => setOnline(false),
    );
  }, []);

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

  return <AccountContext.Provider value={{ uid, profile, wallet, walletLoaded, online }}>{children}</AccountContext.Provider>;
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
