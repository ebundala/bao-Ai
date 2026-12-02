import { type Announcement, ANNOUNCEMENTS, type CampaignProgress, parseAnnouncement, type BoardDef, type ChatMessage, type GameSettings, parseSettings, SETTINGS_CONFIG, type Friend, type Invitable, type Invite, type League, type Move, type OnlineGame, parseBoards, type Profile, type QuickChat, SHOP_CONFIG, type Sponsor, type ThemeId, type Ticket, type VariantId, type Wallet } from '@bao/engine';
import { collection, doc, getDoc, getDocs, limit, limitToLast, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { t } from '@/i18n';
import { firebase } from './firebase';

const call = <Req, Res>(name: string) => (data: Req) =>
  httpsCallable<Req, Res>(firebase().fns, name)(data).then((r) => r.data);

export const joinQueue = call<
  { variant: VariantId; stake: number },
  { waiting: true; since: number } | { waiting: false; gameId: string }
>('joinQueue');
export const leaveQueue = call<{ variant: VariantId; stake: number }, { ok: true }>('leaveQueue');
export const submitMove = call<{ gameId: string; move: Move; expectedSeq: number }, { seq: number; status: string }>(
  'submitMove',
);
export const resign = call<{ gameId: string }, { seq: number }>('resign');
export const claimTimeout = call<{ gameId: string }, { seq: number }>('claimTimeout');
export const createInvite = call<{ variant: VariantId; stake: number; sponsor?: Sponsor }, { code: string; expiresAt: number }>('createInvite');
export const joinInvite = call<{ code: string; accept?: boolean }, { gameId: string }>('joinInvite');
/** Turn down a challenge addressed to you (the challenger is told). */
export const declineInvite = call<{ code: string }, { ok: true }>('declineInvite');
export const cancelInvite = call<{ code: string }, { ok: true }>('cancelInvite');
export const requestRematch = call<{ gameId: string }, { gameId: string | null }>('requestRematch');
export const registerPushToken = call<{ token: string }, { ok: true }>('registerPushToken');

export const setName = call<{ name: string }, { name: string }>('setName');
export const claimDailyBonus = call<Record<string, never>, { coins: number; reward: number; streak: number }>('claimDailyBonus');
/** A regular ad reward, or a refill when the player couldn't afford the lowest table. */
export const claimAdReward = call<Record<string, never>, { coins: number; reward: number; refill?: boolean; left: number; refillsLeft: number }>(
  'claimAdReward',
);
/** Links Play Games to this account, or returns a token for the account it already belongs to. */
export const playGamesSignIn = call<{ code: string }, { linked: true } | { linked: false; token: string }>('playGamesSignIn');
export const refreshPro = call<Record<string, never>, { proUntil: number | null }>('refreshPro');
export const buyTheme = call<{ theme: ThemeId }, { coins: number; equipped: ThemeId }>('buyTheme');
export const equipTheme = call<{ theme: ThemeId }, { equipped: ThemeId }>('equipTheme');
export const addFriend = call<{ gameId: string }, Friend>('addFriend');
export const removeFriend = call<{ uid: string }, { ok: true }>('removeFriend');
export const challengeFriend = call<{ uid: string; variant: VariantId; stake?: number; sponsor?: Sponsor }, { code: string }>('challengeFriend');
/** Players this player may challenge, by name, email or player id (never returns emails). */
export const findPlayers = call<{ query: string }, { players: { uid: string; name: string; friend: boolean }[] }>('findPlayers');
/** Who may find and challenge this player directly. */
export const setPrivacy = call<{ invitable: Invitable }, { invitable: Invitable }>('setPrivacy');

export function watchProfile(uid: string, cb: (p: Profile | null) => void) {
  return onSnapshot(doc(firebase().db, 'profiles', uid), (s) => cb((s.data() as Profile) ?? null), () => cb(null));
}

export function watchWallet(uid: string, cb: (w: Wallet | null) => void) {
  return onSnapshot(doc(firebase().db, 'wallets', uid), (s) => cb((s.data() as Wallet) ?? null), () => cb(null));
}

/** The shop's board catalog, live (the built-in boards until the config document exists). */
export function watchBoards(cb: (boards: BoardDef[]) => void) {
  return onSnapshot(
    doc(firebase().db, SHOP_CONFIG.collection, SHOP_CONFIG.doc),
    (s) => cb(parseBoards(s.exists() ? s.data() : null)),
    () => {},
  );
}

/** The remote game settings, live (the defaults until the settings document exists). */
export function watchSettings(cb: (settings: GameSettings) => void) {
  return onSnapshot(
    doc(firebase().db, SETTINGS_CONFIG.collection, SETTINGS_CONFIG.doc),
    (s) => cb(parseSettings(s.exists() ? s.data() : null)),
    () => {},
  );
}

export function watchFriends(uid: string, cb: (f: Friend[]) => void) {
  return onSnapshot(
    query(collection(firebase().db, 'friends', uid, 'list'), orderBy('name')),
    (s) => cb(s.docs.map((d) => d.data() as Friend)),
    () => cb([]),
  );
}

export interface LeaderboardRow {
  uid: string;
  name: string;
  rating: number;
  played: number;
}

/** Top rated players for a variant (only players who've played it rated). */
export async function fetchLeaderboard(variant: VariantId, max = 50): Promise<LeaderboardRow[]> {
  const snap = await getDocs(
    query(collection(firebase().db, 'profiles'), orderBy(`ratings.${variant}`, 'desc'), limit(max)),
  );
  return snap.docs.map((d) => {
    const p = d.data() as Profile;
    return { uid: d.id, name: p.name, rating: p.ratings[variant] ?? 0, played: p.stats[variant]?.played ?? 0 };
  });
}

/** An invite this player may read (a challenge addressed to them, or their own); null otherwise. */
export async function getInvite(code: string): Promise<Invite | null> {
  try {
    const snap = await getDoc(doc(firebase().db, 'invites', code));
    return snap.exists() ? (snap.data() as Invite) : null;
  } catch {
    return null; // someone else's open invite: not readable, which is fine
  }
}

export function watchInvite(code: string, cb: (i: Invite | null) => void, onError: (e: Error) => void) {
  return onSnapshot(doc(firebase().db, 'invites', code), (snap) => cb((snap.data() as Invite) ?? null), onError);
}

export function watchGame(gameId: string, cb: (g: OnlineGame) => void, onError: (e: Error) => void) {
  return onSnapshot(
    doc(firebase().db, 'games', gameId),
    (snap) => snap.exists() && cb(snap.data() as OnlineGame),
    onError,
  );
}

/** The player's online games still being played, most recently moved first. */
export function watchActiveGames(uid: string, cb: (g: (OnlineGame & { id: string })[]) => void) {
  return onSnapshot(
    query(collection(firebase().db, 'games'), where('players', 'array-contains', uid), where('status', '==', 'active')),
    (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as OnlineGame), id: d.id })).sort((a, b) => b.updatedAt - a.updatedAt)),
    () => cb([]),
  );
}

/** The player's latest finished games, newest first: where a rematch request would be waiting. */
export function watchRecentFinished(uid: string, cb: (g: (OnlineGame & { id: string })[]) => void) {
  return onSnapshot(
    query(
      collection(firebase().db, 'games'),
      where('players', 'array-contains', uid),
      where('status', '==', 'finished'),
      orderBy('updatedAt', 'desc'),
      limit(5),
    ),
    (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as OnlineGame), id: d.id }))),
    () => cb([]),
  );
}

/** Challenges addressed to the player (from a friend, or a league match) that nobody has joined yet. */
export function watchChallenges(uid: string, cb: (i: Invite[]) => void) {
  return onSnapshot(
    query(collection(firebase().db, 'invites'), where('guest', '==', uid), where('gameId', '==', null), limit(20)),
    (snap) => cb(snap.docs.map((d) => d.data() as Invite)),
    () => cb([]),
  );
}

/** The player's own latest invites and challenges: to hear when one is joined or turned down. */
export function watchMyInvites(uid: string, cb: (i: Invite[]) => void) {
  return onSnapshot(
    query(collection(firebase().db, 'invites'), where('host', '==', uid), orderBy('createdAt', 'desc'), limit(10)),
    (snap) => cb(snap.docs.map((d) => d.data() as Invite)),
    () => cb([]),
  );
}

/** Active announcements from the admin portal (each still checked against its dates when shown). */
export function watchAnnouncements(cb: (a: Announcement[]) => void) {
  return onSnapshot(
    query(collection(firebase().db, ANNOUNCEMENTS), where('active', '==', true), limit(30)),
    (snap) => cb(snap.docs.map((d) => parseAnnouncement(d.id, d.data())).filter((a): a is Announcement => a !== null)),
    () => cb([]),
  );
}

/** This player's progress on reward campaigns, by announcement id. */
export function watchCampaignProgress(uid: string, cb: (p: Record<string, CampaignProgress>) => void) {
  return onSnapshot(
    collection(firebase().db, 'users', uid, 'campaigns'),
    (snap) => cb(Object.fromEntries(snap.docs.map((d) => [d.id, { counts: d.data().counts ?? {}, claimedAt: d.data().claimedAt ?? null }]))),
    () => cb({}),
  );
}
/** Claims a campaign's coins (the server checks the tasks are done). */
export const claimCampaignReward = call<{ id: string }, { coins: number; reward: number }>('claimCampaignReward');

export const createLeague = call<{ name: string; variant: VariantId; fee: number; days: number }, { leagueId: string; code: string }>(
  'createLeague',
);
export const joinLeague = call<{ code: string }, { leagueId: string }>('joinLeague');
export const leaveLeague = call<{ leagueId: string }, { ok: true }>('leaveLeague');
export const startLeague = call<{ leagueId: string }, { fixtures: number }>('startLeague');
/** Challenge for a league match: `join` means the opponent is already waiting with `code`. */
export const challengeFixture = call<{ leagueId: string; fixture: number }, { code: string; join: boolean }>('challengeFixture');

export function watchLeague(id: string, cb: (l: League | null) => void, onError: (e: Error) => void) {
  return onSnapshot(doc(firebase().db, 'leagues', id), (snap) => cb((snap.data() as League) ?? null), onError);
}

/** Leagues the player is in, newest first. */
export function watchMyLeagues(uid: string, cb: (l: League[]) => void, onError: (e: Error) => void) {
  return onSnapshot(
    query(collection(firebase().db, 'leagues'), where('players', 'array-contains', uid), orderBy('createdAt', 'desc'), limit(20)),
    (snap) => cb(snap.docs.map((d) => d.data() as League)),
    onError,
  );
}

export const sendChat = call<{ gameId: string; text?: string; quick?: QuickChat }, { ok: true }>('sendChat');

export type ChatEntry = ChatMessage & { id: string };

/** The latest chat messages of a game, oldest first. */
export function watchChat(gameId: string, cb: (m: ChatEntry[]) => void, onError: (e: Error) => void) {
  return onSnapshot(
    query(collection(firebase().db, 'games', gameId, 'chat'), orderBy('at'), limitToLast(50)),
    (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as ChatMessage), id: d.id }))),
    onError,
  );
}

export function watchTicket(uid: string, cb: (t: Ticket | null) => void, onError: (e: Error) => void) {
  return onSnapshot(doc(firebase().db, 'tickets', uid), (snap) => cb((snap.data() as Ticket) ?? null), onError);
}

/** Human-readable text for callable/network errors. */
export function errorText(e: unknown): string {
  const err = e as { code?: string; message?: string };
  switch (err.code) {
    case 'functions/unavailable':
    case 'functions/internal':
    case 'unavailable':
      return t('error.offline');
    case 'functions/aborted':
      return t('error.stale');
    default:
      return err.message || t('error.generic');
  }
}
