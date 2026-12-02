import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Transaction } from 'firebase-admin/firestore';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { getStorage } from 'firebase-admin/storage';
import { defineSecret, defineString } from 'firebase-functions/params';
import { CallableRequest, HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { PgsLink, pgsDecision, playerFromAuthCode } from './playGames';
import { downloadUrl, imageKind, MAX_TEXTURE_BYTES, ownersFromPolicy, texturePath } from './admin';
import {
  applySubmittedMove,
  checkJoin,
  claimTimeout as claimTimeoutLogic,
  GameError,
  Invite,
  inviteCodeFree,
  isVariant,
  makeInviteCode,
  newGame,
  newInvite,
  normalizeCode,
  OnlineGame,
  pairOrWait,
  QueueTicket,
  requestRematch as requestRematchLogic,
  resign as resignLogic,
} from './logic';
import {
  BoardDef,
  checkBoards,
  DEFAULT_BOARDS,
  parseBoards,
  PRO_ENTITLEMENT,
  SHOP_CONFIG,
  Announcement,
  campaignComplete,
  CampaignEvent,
  isLive,
  matchingTasks,
  INVITABLE,
  Invitable,
  nameKey,
  COINS_OFFERING,
  coinsForProduct,
  ANNOUNCEMENTS,
  checkAnnouncement,
  isAppLink,
  parseAnnouncement,
  SPONSORS,
  Sponsor,
  stakeShares,
  Friend,
  League,
  LeagueRef,
  isStake,
  GameSettings,
  minStake,
  checkSettings,
  DEFAULT_SETTINGS,
  parseSettings,
  SETTINGS_CONFIG,
  SETTINGS_SPEC,
  queueId,
  Profile,
  VariantId,
  Wallet,
} from '@bao/engine';
import {
  applyCoins,
  buyTheme as buyThemeLogic,
  adRewardsLeft,
  claimAdReward as claimAdRewardLogic,
  coinsForEvent,
  proUntilFromEntitlements,
  PurchaseEvent,
  settleExpiredPro,
  takeStake,
  claimDaily,
  defaultProfile,
  defaultWallet,
  equipTheme as equipThemeLogic,
  ratingOf,
  settleGame,
  validateName,
} from './progress';
import { ChatMeta, prepareChat } from './chat';
import { invitePreview, withPreview } from './preview';
import { canReach, countSearch, parsePlayerQuery } from './players';
import { variants } from '@bao/engine';
import {
  cancelLeague,
  finishLeague,
  joinLeague as joinLeagueLogic,
  leaveLeague as leaveLeagueLogic,
  newLeague,
  playableFixture,
  recordLeagueResult,
  startLeague as startLeagueLogic,
  validateLeague,
} from './league';
import {
  addToken,
  challengeDeclinedMessage,
  challengeMessage,
  friendJoinedMessage,
  isPushToken,
  rematchMessage,
  sendPush,
  rematchAskedMessage,
  yourTurnMessage,
} from './push';

initializeApp();
const db = getFirestore();
// Moves have optional fields (dir, kichwa, safari) that may be undefined.
db.settings({ ignoreUndefinedProperties: true });

const REGION = 'europe-west1';

function uidOf(req: CallableRequest): string {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first');
  return uid;
}

// ——— Remote settings (config/settings, edited in the admin portal) ———

let live: { settings: GameSettings; at: number } | null = null;
const SETTINGS_CACHE_MS = 30_000;

/** Reads the remote settings, at most every 30 s per instance (defaults until the document exists). */
async function loadSettings(): Promise<GameSettings> {
  if (live && Date.now() - live.at < SETTINGS_CACHE_MS) return live.settings;
  try {
    const snap = await db.collection(SETTINGS_CONFIG.collection).doc(SETTINGS_CONFIG.doc).get();
    live = { settings: parseSettings(snap.exists ? snap.data() : null), at: Date.now() };
  } catch (e) {
    // Keep playing on the last settings (or the defaults) if the read fails.
    console.warn('settings read failed', e);
    live = { settings: live?.settings ?? parseSettings(null), at: Date.now() };
  }
  return live.settings;
}

/** The settings loaded for this request (every handler loads them first, in guard). */
const S = (): GameSettings => live?.settings ?? parseSettings(null);

/** Turn engine/game errors into callable errors the client can show. */
async function guard<T>(fn: () => Promise<T>): Promise<T> {
  await loadSettings();
  try {
    return await fn();
  } catch (e) {
    if (e instanceof GameError) throw new HttpsError(e.code, e.message);
    throw e;
  }
}

const profileRef = (uid: string) => db.collection('profiles').doc(uid);
const walletRef = (uid: string) => db.collection('wallets').doc(uid);
const leagueRef = (id: string) => db.collection('leagues').doc(id);

/** Once a match has a result, it no longer needs its game or invite. */
const clearFixture = (league: League, index: number): League => ({
  ...league,
  fixtures: league.fixtures.map((f, i) => (i === index ? { ...f, inviteCode: null } : f)),
});

/**
 * Reads the wallets needed to pay a finished league's prizes (call during the read phase),
 * and returns the function that writes them. `skip` are wallets the caller already writes.
 */
async function leaguePayoutReads(tx: Transaction, league: League, skip: string[] = []) {
  const winners = Object.entries(league.prizes ?? {}).filter(([uid, coins]) => coins > 0 && !skip.includes(uid));
  const wallets = await Promise.all(winners.map(([uid]) => readWallet(tx, uid)));
  return () => winners.forEach(([uid, coins], i) => tx.set(walletRef(uid), { ...wallets[i]!, coins: wallets[i]!.coins + coins }));
}

/** Prize coins for a player from a league that just finished (0 otherwise). */
const leaguePrize = (league: League | null, uid: string) => (league?.status === 'finished' ? (league.prizes?.[uid] ?? 0) : 0);

/** Read a profile inside a transaction, falling back to a fresh default. */
async function readProfile(tx: Transaction, uid: string): Promise<Profile> {
  const snap = await tx.get(profileRef(uid));
  const p = snap.exists ? (snap.data() as Profile) : defaultProfile(uid, Date.now());
  // Keep the search key in step with the name (saved with the profile's next write).
  return { ...p, nameKey: nameKey(p.name) };
}

async function readWallet(tx: Transaction, uid: string): Promise<Wallet> {
  const snap = await tx.get(walletRef(uid));
  return settleExpiredPro(snap.exists ? (snap.data() as Wallet) : defaultWallet(S()), Date.now());
}

/**
 * A new game with both players' names and ratings filled in, and both players' stakes taken
 * (`me` is the player asking, for the error message if someone can't pay). Reads profiles
 * and wallets, so call it before any writes in the transaction; it then writes the wallets.
 */
async function seatedGame(
  tx: Transaction,
  me: string,
  variant: VariantId,
  a: string,
  b: string,
  now: number,
  stake: number,
  random?: () => number,
  league?: LeagueRef,
  /** What each player puts in (an invite one player sponsors); each the stake otherwise. */
  shareOf?: (uid: string) => number,
) {
  const game = newGame(variant, a, b, now, random, S());
  const [p0, p1] = await Promise.all(game.players.map((uid) => readProfile(tx, uid)));
  // League matches are paid for by the league's entry fee; other games take the table's stake.
  if (league) stake = 0;
  const shares = game.players.map((uid) => (stake ? (shareOf ? shareOf(uid) : stake) : 0)) as [number, number];
  if (stake) {
    const wallets = await Promise.all(game.players.map((uid) => readWallet(tx, uid)));
    const paid = game.players.map((uid, i) => (shares[i] ? takeStake(wallets[i]!, shares[i]!, uid === me) : wallets[i]!));
    game.players.forEach((uid, i) => tx.set(walletRef(uid), paid[i]!));
  }
  return {
    ...game,
    stake,
    ...(stake ? { paid: shares } : {}),
    ...(league ? { league } : {}),
    names: [p0!.name, p1!.name] as [string, string],
    ratings: [ratingOf(p0!, variant), ratingOf(p1!, variant)] as [number, number],
  };
}

/** Refuse early (before queueing or inviting) when a player can't cover the stake. */
async function requireStake(uid: string, stake: number) {
  const w = await db.runTransaction((tx) => readWallet(tx, uid));
  takeStake(w, stake, true);
}

/** Who pays an invite's stakes, from a request (each their own when not given). */
function sponsorOf(data: Record<string, unknown> | undefined): Sponsor {
  const raw = data?.sponsor;
  if (raw === undefined) return 'each';
  if (!SPONSORS.includes(raw as Sponsor)) throw new HttpsError('invalid-argument', 'Unknown sponsor');
  return raw as Sponsor;
}

/** The stake table a request asks for (the lowest when none is given). */
function stakeOf(data: Record<string, unknown> | undefined): number {
  const raw = data?.stake;
  if (raw === undefined) return minStake(S());
  if (!isStake(raw, S())) throw new HttpsError('invalid-argument', 'Pick one of the tables');
  return raw;
}

/**
 * Load a game in a transaction, transform it, write it back. When the change
 * ends the game, ratings, stats and coins are settled in the same transaction.
 */
async function updateGame(gameId: unknown, fn: (g: OnlineGame) => OnlineGame) {
  if (typeof gameId !== 'string' || !gameId) throw new HttpsError('invalid-argument', 'gameId is required');
  const ref = db.collection('games').doc(gameId);
  const { before, next } = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new GameError('not-found', 'No such game');
    const before = snap.data() as OnlineGame;
    let next = fn(before);
    if (before.status === 'active' && next.status === 'finished') {
      // All reads must come before the first write.
      const leagueSnap = next.league ? await tx.get(leagueRef(next.league.id)) : null;
      const [p0, p1, w0, w1] = await Promise.all([
        readProfile(tx, next.players[0]),
        readProfile(tx, next.players[1]),
        readWallet(tx, next.players[0]),
        readWallet(tx, next.players[1]),
      ]);
      // A league match: record the result (seats match the fixture: `a` moves first). If it
      // was the last match the league finishes, and its prizes are paid in this transaction.
      const league =
        next.league && leagueSnap?.exists
          ? recordLeagueResult(leagueSnap.data() as League, next.league.fixture, next.winner)
          : null;
      const payPrizes = league?.status === 'finished' ? await leaguePayoutReads(tx, league, next.players) : null;
      // Reads done: writes from here on.
      if (league && next.league) tx.set(leagueRef(league.id), clearFixture(league, next.league.fixture));
      payPrizes?.();
      const settled = settleGame(next, [p0, p1], S());
      next = { ...next, ratingDelta: settled.ratingDelta };
      tx.set(profileRef(next.players[0]), settled.profiles[0]);
      tx.set(profileRef(next.players[1]), settled.profiles[1]);
      tx.set(walletRef(next.players[0]), { ...w0, coins: w0.coins + settled.coins[0] + leaguePrize(league, next.players[0]) });
      tx.set(walletRef(next.players[1]), { ...w1, coins: w1.coins + settled.coins[1] + leaguePrize(league, next.players[1]) });
    }
    tx.set(ref, next);
    return { before, next };
  });
  if (before.status === 'active' && next.status === 'finished') {
    // Reward campaigns: both finished a game; the winner won one.
    await recordCampaign(next.players, { kind: 'play', variant: next.variant });
    if (next.winner === 0 || next.winner === 1) await recordCampaign([next.players[next.winner]], { kind: 'win', variant: next.variant });
  }
  return { before, next, result: { seq: next.seq, status: next.status } };
}

/** Push tokens live in users/{uid}, which only the server can read. */
async function tokensOf(uid: string): Promise<string[]> {
  const snap = await db.collection('users').doc(uid).get();
  return (snap.data()?.pushTokens as string[] | undefined) ?? [];
}

/** Make a move. The server runs the same rules engine, so clients can't cheat. */
export const submitMove = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const { gameId, move, expectedSeq } = (req.data ?? {}) as Record<string, unknown>;
    const { before, next, result } = await updateGame(gameId, (g) =>
      applySubmittedMove(g, uid, move, expectedSeq, Date.now()),
    );
    // Tell the other player it's their turn (not after a Kalah extra turn).
    if (next.status === 'active' && next.state.toMove !== before.state.toMove) {
      const opponent = next.players[next.state.toMove];
      await sendPush(yourTurnMessage(await tokensOf(opponent), gameId as string, next.variant));
    }
    return result;
  }),
);

export const resign = onCall({ region: REGION }, (req) =>
  guard(() => {
    const uid = uidOf(req);
    return updateGame((req.data ?? {}).gameId, (g) => resignLogic(g, uid, Date.now())).then((r) => r.result);
  }),
);

/** Either player can end the game once the mover's clock runs out. */
export const claimTimeout = onCall({ region: REGION }, (req) =>
  guard(() => {
    const uid = uidOf(req);
    return updateGame((req.data ?? {}).gameId, (g) => {
      if (!g.players.includes(uid)) throw new GameError('permission-denied', 'You are not playing in this game');
      return claimTimeoutLogic(g, Date.now());
    }).then((r) => r.result);
  }),
);

/**
 * Join the matchmaking queue for a variant. Either pairs you with the waiting
 * player (returns gameId) or makes you the waiting player. The waiting player
 * learns about the match from tickets/{uid}.
 */
export const joinQueue = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const variant = (req.data ?? {}).variant;
    if (!isVariant(variant)) throw new HttpsError('invalid-argument', 'Unknown variant');
    const stake = stakeOf(req.data);
    const queueRef = db.collection('queues').doc(queueId(variant, stake));
    await requireStake(uid, stake);

    return db.runTransaction(async (tx) => {
      const now = Date.now();
      const snap = await tx.get(queueRef);
      let outcome = pairOrWait(snap.exists ? (snap.data() as QueueTicket) : null, uid, now, S());
      if (outcome.kind === 'match' && (await readWallet(tx, outcome.opponent)).coins < stake) {
        // The waiting player spent their coins meanwhile: they leave the queue, we wait instead.
        tx.delete(db.collection('tickets').doc(outcome.opponent));
        outcome = pairOrWait(null, uid, now, S());
      }
      if (outcome.kind === 'wait') {
        tx.set(queueRef, outcome.ticket);
        tx.set(db.collection('tickets').doc(uid), { variant, stake, gameId: null, since: now });
        return { waiting: true as const, since: now };
      }
      const gameRef = db.collection('games').doc();
      const game = await seatedGame(tx, uid, variant, outcome.opponent, uid, now, stake);
      tx.set(gameRef, game);
      tx.delete(queueRef);
      tx.set(db.collection('tickets').doc(outcome.opponent), { variant, stake, gameId: gameRef.id, since: now });
      tx.delete(db.collection('tickets').doc(uid));
      return { waiting: false as const, gameId: gameRef.id };
    });
  }),
);

export const leaveQueue = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const variant = (req.data ?? {}).variant;
    if (!isVariant(variant)) throw new HttpsError('invalid-argument', 'Unknown variant');
    const queueRef = db.collection('queues').doc(queueId(variant, stakeOf(req.data)));
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(queueRef);
      if (snap.exists && (snap.data() as QueueTicket).uid === uid) tx.delete(queueRef);
      tx.delete(db.collection('tickets').doc(uid));
    });
    return { ok: true };
  }),
);

/** Create a private game and get a code to share with a friend. */
export const createInvite = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const variant = (req.data ?? {}).variant;
    if (!isVariant(variant)) throw new HttpsError('invalid-argument', 'Unknown variant');
    const stake = stakeOf(req.data);
    const sponsor = sponsorOf(req.data);
    const { host } = stakeShares(stake, sponsor);
    if (host) await requireStake(uid, host);
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = makeInviteCode();
      const ref = db.collection('invites').doc(code);
      const created = await db.runTransaction(async (tx) => {
        const now = Date.now();
        const snap = await tx.get(ref);
        if (!inviteCodeFree(snap.exists ? (snap.data() as Invite) : null, now)) return null;
        const me = await readProfile(tx, uid);
        const invite = { ...newInvite(code, variant, uid, now, stake, S()), sponsor, hostName: me.name };
        tx.set(ref, invite);
        return invite;
      });
      if (created) return { code: created.code, expiresAt: created.expiresAt };
    }
    throw new HttpsError('resource-exhausted', 'Could not create an invite, please try again');
  }),
);

/** Join a friend's game by code. */
export const joinInvite = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const code = normalizeCode((req.data ?? {}).code);
    const ref = db.collection('invites').doc(code);
    const { gameId, invite } = await db.runTransaction(async (tx) => {
      const now = Date.now();
      const snap = await tx.get(ref);
      const invite = checkJoin(snap.exists ? (snap.data() as Invite) : null, uid, now);
      if (invite.guest && invite.guest !== uid) throw new GameError('permission-denied', 'This challenge is for someone else');
      if (invite.declinedAt) throw new GameError('failed-precondition', 'This challenge was turned down');
      const shares = stakeShares(invite.stake ?? minStake(S()), invite.sponsor);
      // Asked to cover both stakes: the guest says yes first (the app asks, then joins with accept).
      if (!invite.league && invite.sponsor === 'guest' && (req.data ?? {}).accept !== true) {
        throw new HttpsError('failed-precondition', `${invite.hostName || 'Your friend'} asks you to cover both stakes: ${shares.guest} coins`, {
          confirm: true,
          cost: shares.guest,
          hostName: invite.hostName ?? null,
        });
      }
      const me = await readProfile(tx, uid);
      const gameRef = db.collection('games').doc();
      if (invite.league) {
        // A league match: the fixture's `a` moves first; no stake (the entry fee paid for it).
        const lsnap = await tx.get(leagueRef(invite.league.id));
        const league = lsnap.data() as League | undefined;
        const f = playableFixture(league, uid, invite.league.fixture, now);
        // random 0 seats `a` first, so game seats line up with the fixture.
        tx.set(gameRef, await seatedGame(tx, uid, invite.variant, f.a, f.b, now, 0, () => 0, invite.league));
        tx.set(leagueRef(league!.id), {
          ...league!,
          fixtures: league!.fixtures.map((x, i) => (i === invite.league!.fixture ? { ...x, gameId: gameRef.id, inviteCode: null } : x)),
        });
      } else {
        const stake = invite.stake ?? minStake(S());
        const shareOf = (u: string) => (u === invite.host ? shares.host : shares.guest);
        tx.set(gameRef, await seatedGame(tx, uid, invite.variant, invite.host, uid, now, stake, undefined, undefined, shareOf));
      }
      // The host's notifications say who joined.
      tx.update(ref, { gameId: gameRef.id, joinedAt: now, guestName: me.name });
      return { gameId: gameRef.id, invite };
    });
    await sendPush(friendJoinedMessage(await tokensOf(invite.host), gameId, invite.variant));
    await recordCampaign([invite.host, uid], { kind: 'friend', variant: invite.variant });
    return { gameId };
  }),
);

/** The host can withdraw an invite nobody has used yet. */
export const cancelInvite = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const ref = db.collection('invites').doc(normalizeCode((req.data ?? {}).code));
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const invite = snap.data() as Invite | undefined;
      if (invite && invite.host === uid && !invite.gameId) tx.delete(ref);
    });
    return { ok: true };
  }),
);

/**
 * The friend a challenge is addressed to turns it down: the host's notifications say so, and
 * the invite can't be joined any more (a league match can be challenged again).
 */
export const declineInvite = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const ref = db.collection('invites').doc(normalizeCode((req.data ?? {}).code));
    const out = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const invite = snap.data() as Invite | undefined;
      if (!invite || invite.guest !== uid || invite.gameId || invite.declinedAt) return null;
      const me = await readProfile(tx, uid);
      const now = Date.now();
      tx.update(ref, { declinedAt: now, expiresAt: now, guestName: me.name });
      return { host: invite.host, name: me.name, variant: invite.variant };
    });
    if (out) await sendPush(challengeDeclinedMessage(await tokensOf(out.host), out.name, out.variant));
    return { ok: true };
  }),
);

/** Ask for a rematch; when both players have asked, a new game starts. */
export const requestRematch = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const gameId = (req.data ?? {}).gameId;
    if (typeof gameId !== 'string' || !gameId) throw new HttpsError('invalid-argument', 'gameId is required');
    const ref = db.collection('games').doc(gameId);
    const out = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new GameError('not-found', 'No such game');
      const outcome = requestRematchLogic(snap.data() as OnlineGame, uid, Date.now());
      if (!outcome.start) {
        const before = snap.data() as OnlineGame;
        tx.set(ref, outcome.game);
        const seat = outcome.game.players.indexOf(uid);
        return {
          started: false as const,
          opponent: outcome.game.players[1 - seat]!,
          // Tell the opponent only the first time this player asks.
          firstAsk: !(before.rematchBy ?? []).includes(uid),
          name: outcome.game.names?.[seat],
          variant: outcome.game.variant,
        };
      }
      const nextRef = db.collection('games').doc();
      // Swap seats: the previous North moves first.
      const fresh = await seatedGame(
        tx,
        uid,
        outcome.next.variant,
        outcome.next.players[0],
        outcome.next.players[1],
        Date.now(),
        // Same table again (league games have no rematch stake).
        outcome.game.league ? 0 : (outcome.game.stake ?? minStake(S())),
        () => 0,
      );
      tx.set(nextRef, fresh);
      tx.set(ref, { ...outcome.game, rematchGameId: nextRef.id });
      return { started: true as const, gameId: nextRef.id, next: fresh };
    });
    if (out.started) {
      const first = out.next.players[0];
      if (first !== uid) await sendPush(rematchMessage(await tokensOf(first), out.gameId, out.next.variant));
      return { gameId: out.gameId };
    }
    if (out.firstAsk) await sendPush(rematchAskedMessage(await tokensOf(out.opponent), gameId, out.variant, out.name));
    return { gameId: null };
  }),
);

/** Save this device's Expo push token so we can send "your turn" notifications. */
export const registerPushToken = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const token = (req.data ?? {}).token;
    if (!isPushToken(token)) throw new HttpsError('invalid-argument', 'Not a push token');
    const ref = db.collection('users').doc(uid);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      tx.set(ref, { pushTokens: addToken(snap.data()?.pushTokens, token) }, { merge: true });
    });
    return { ok: true };
  }),
);

/** Ends games where the player to move has run out of time and nobody claimed it. */
export const sweepTimeouts = onSchedule({ schedule: 'every 1 minutes', region: REGION }, async () => {
  await loadSettings();
  const now = Date.now();
  const overdue = await db
    .collection('games')
    .where('status', '==', 'active')
    .where('turnDeadline', '<', now)
    .limit(200)
    .get();
  await sweepLeagues(now).catch((e) => console.warn('league sweep failed', e));
  await Promise.all(
    overdue.docs.map((d) =>
      updateGame(d.id, (g) => (g.status === 'active' && g.turnDeadline < Date.now() ? claimTimeoutLogic(g, Date.now()) : g)).catch(
        (e) => console.warn('sweep failed', d.id, e),
      ),
    ),
  );
});

/** Pick a display name (shown to opponents and on leaderboards). */
export const setName = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const name = validateName((req.data ?? {}).name);
    await db.runTransaction(async (tx) => {
      const profile = await readProfile(tx, uid);
      tx.set(profileRef(uid), { ...profile, name, nameKey: nameKey(name) });
    });
    return { name };
  }),
);

/** Free coins once per (UTC) day. */
export const claimDailyBonus = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const out = await db.runTransaction(async (tx) => {
      const before = await readWallet(tx, uid);
      const wallet = claimDaily(before, Date.now(), S());
      tx.set(walletRef(uid), wallet);
      return { coins: wallet.coins, reward: wallet.coins - before.coins, streak: wallet.streak ?? 1 };
    });
    await recordCampaign([uid], { kind: 'daily' });
    return out;
  }),
);

/**
 * The shop's boards from the shop config document (built-in boards until it exists). Read in
 * the purchase's transaction, so a price change can't slip between check and payment.
 */
async function readBoards(tx: Transaction): Promise<BoardDef[]> {
  const snap = await tx.get(db.collection(SHOP_CONFIG.collection).doc(SHOP_CONFIG.doc));
  return parseBoards(snap.exists ? snap.data() : null);
}

export const buyTheme = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    return db.runTransaction(async (tx) => {
      const wallet = buyThemeLogic(await readWallet(tx, uid), (req.data ?? {}).theme, await readBoards(tx));
      tx.set(walletRef(uid), wallet);
      return { coins: wallet.coins, equipped: wallet.equipped };
    });
  }),
);

export const equipTheme = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    return db.runTransaction(async (tx) => {
      const wallet = equipThemeLogic(await readWallet(tx, uid), (req.data ?? {}).theme, Date.now(), await readBoards(tx));
      tx.set(walletRef(uid), wallet);
      return { equipped: wallet.equipped };
    });
  }),
);

// ——— Leagues ———

/** Pays a league entry fee (throws if the player is short). */
function payFee(wallet: Wallet, fee: number): Wallet {
  if (wallet.coins < fee) throw new GameError('failed-precondition', `You need ${fee} coins to enter this league`);
  return { ...wallet, coins: wallet.coins - fee };
}

/** Refund coins to players (read the wallets before any write in the transaction). */
async function refundReads(tx: Transaction, refunds: Record<string, number>) {
  const entries = Object.entries(refunds).filter(([, c]) => c > 0);
  const wallets = await Promise.all(entries.map(([uid]) => readWallet(tx, uid)));
  return () => entries.forEach(([uid, c], i) => tx.set(walletRef(uid), { ...wallets[i]!, coins: wallets[i]!.coins + c }));
}

/** Start a league among friends; the host pays the entry fee and gets a code to share. */
export const createLeague = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const input = validateLeague((req.data ?? {}) as Record<string, unknown>, S());
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = makeInviteCode();
      const taken = await db.collection('leagues').where('code', '==', code).where('status', 'in', ['open', 'running']).limit(1).get();
      if (!taken.empty) continue;
      const ref = db.collection('leagues').doc();
      await db.runTransaction(async (tx) => {
        const [me, wallet] = await Promise.all([readProfile(tx, uid), readWallet(tx, uid)]);
        tx.set(walletRef(uid), payFee(wallet, input.fee));
        tx.set(ref, newLeague(ref.id, code, uid, me.name, input, Date.now(), S()));
      });
      return { leagueId: ref.id, code };
    }
    throw new HttpsError('resource-exhausted', 'Could not create a league, please try again');
  }),
);

/** Join a friend's league by its code, paying the entry fee. */
export const joinLeague = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const code = normalizeCode((req.data ?? {}).code);
    const found = await db.collection('leagues').where('code', '==', code).where('status', '==', 'open').limit(1).get();
    if (found.empty) throw new GameError('not-found', 'No open league with that code');
    const ref = found.docs[0]!.ref;
    await db.runTransaction(async (tx) => {
      const [snap, me, wallet] = await Promise.all([tx.get(ref), readProfile(tx, uid), readWallet(tx, uid)]);
      const league = joinLeagueLogic(snap.data() as League | undefined, uid, me.name, S());
      tx.set(walletRef(uid), payFee(wallet, league.fee));
      tx.set(ref, league);
    });
    return { leagueId: ref.id };
  }),
);

/** Leave a league before it starts (fee refunded); the host leaving calls it off for all. */
export const leaveLeague = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const id = (req.data ?? {}).leagueId;
    if (typeof id !== 'string' || !id) throw new HttpsError('invalid-argument', 'leagueId is required');
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(leagueRef(id));
      const out = leaveLeagueLogic(snap.data() as League | undefined, uid);
      const refund = await refundReads(tx, out.refunds);
      tx.set(leagueRef(id), out.league);
      refund();
    });
    return { ok: true };
  }),
);

/** The host starts the league once enough friends have joined. */
export const startLeague = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const id = (req.data ?? {}).leagueId;
    if (typeof id !== 'string' || !id) throw new HttpsError('invalid-argument', 'leagueId is required');
    const league = await db.runTransaction(async (tx) => {
      const snap = await tx.get(leagueRef(id));
      const next = startLeagueLogic(snap.data() as League | undefined, uid, Date.now(), Math.random, S());
      tx.set(leagueRef(id), next);
      return next;
    });
    return { fixtures: league.fixtures.length };
  }),
);

/**
 * Challenge your opponent for a league match: makes an invite only they can accept and
 * notifies them. If they already challenged you, you get their code to join instead.
 */
export const challengeFixture = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const { leagueId, fixture } = (req.data ?? {}) as Record<string, unknown>;
    if (typeof leagueId !== 'string' || !leagueId) throw new HttpsError('invalid-argument', 'leagueId is required');
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = makeInviteCode();
      const inviteRef = db.collection('invites').doc(code);
      const out = await db.runTransaction(async (tx) => {
        const now = Date.now();
        const [lsnap, isnap] = await Promise.all([tx.get(leagueRef(leagueId)), tx.get(inviteRef)]);
        const league = lsnap.data() as League | undefined;
        const f = playableFixture(league, uid, fixture, now);
        const index = fixture as number;
        if (f.inviteCode) {
          const existing = await tx.get(db.collection('invites').doc(f.inviteCode));
          const inv = existing.data() as Invite | undefined;
          if (inv && !inv.gameId && now <= inv.expiresAt) {
            return inv.host === uid ? { code: inv.code, join: false, notify: null } : { code: inv.code, join: true, notify: null };
          }
        }
        if (!inviteCodeFree(isnap.exists ? (isnap.data() as Invite) : null, now)) return null;
        const opponent = f.a === uid ? f.b : f.a;
        tx.set(inviteRef, {
          ...newInvite(code, league!.variant, uid, now, 0, S()),
          guest: opponent,
          hostName: league!.names[uid] ?? 'A friend',
          league: { id: leagueId, fixture: index },
        });
        tx.set(leagueRef(leagueId), {
          ...league!,
          fixtures: league!.fixtures.map((x, i) => (i === index ? { ...x, inviteCode: code } : x)),
        });
        return { code, join: false, notify: { opponent, name: league!.names[uid] ?? 'A friend', variant: league!.variant } };
      });
      if (!out) continue;
      if (out.notify) {
        await sendPush(challengeMessage(await tokensOf(out.notify.opponent), out.code, out.notify.name, out.notify.variant));
      }
      return { code: out.code, join: out.join };
    }
    throw new HttpsError('resource-exhausted', 'Could not start the match, please try again');
  }),
);

/** Finishes leagues past their deadline and calls off open leagues nobody started. */
async function sweepLeagues(now: number) {
  const [overdue, stale] = await Promise.all([
    db.collection('leagues').where('status', '==', 'running').where('endsAt', '<', now).limit(50).get(),
    db.collection('leagues').where('status', '==', 'open').where('createdAt', '<', now - S().leagueOpenDays * 86_400_000).limit(50).get(),
  ]);
  await Promise.all([
    ...overdue.docs.map((d) =>
      db
        .runTransaction(async (tx) => {
          const snap = await tx.get(d.ref);
          const league = snap.data() as League;
          if (league.status !== 'running' || (league.endsAt ?? Infinity) >= Date.now()) return;
          const done = finishLeague(league);
          const pay = await leaguePayoutReads(tx, done);
          tx.set(d.ref, done);
          pay();
        })
        .catch((e) => console.warn('league finish failed', d.id, e)),
    ),
    ...stale.docs.map((d) =>
      db
        .runTransaction(async (tx) => {
          const snap = await tx.get(d.ref);
          const league = snap.data() as League;
          if (league.status !== 'open') return;
          const out = cancelLeague(league);
          const refund = await refundReads(tx, out.refunds);
          tx.set(d.ref, out.league);
          refund();
        })
        .catch((e) => console.warn('league cancel failed', d.id, e)),
    ),
  ]);
}

/**
 * Send a chat message (free text or a ready-made phrase) to the other player in a game.
 * Messages land in games/{gameId}/chat, which only the two players can read.
 */
export const sendChat = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const { gameId, text, quick } = req.data ?? {};
    if (typeof gameId !== 'string' || !gameId) throw new HttpsError('invalid-argument', 'gameId is required');
    const gameRef = db.collection('games').doc(gameId);
    const metaRef = gameRef.collection('chatMeta').doc(uid);
    await db.runTransaction(async (tx) => {
      const [g, m] = await Promise.all([tx.get(gameRef), tx.get(metaRef)]);
      const r = prepareChat(g.data() as OnlineGame | undefined, uid, { text, quick }, m.data() as ChatMeta | undefined, Date.now(), S());
      tx.set(gameRef.collection('chat').doc(), r.message);
      tx.set(metaRef, r.meta);
    });
    return { ok: true };
  }),
);

const friendRef = (uid: string, friend: string) => db.collection('friends').doc(uid).collection('list').doc(friend);

/** Add the opponent from a game you played to your friends. */
export const addFriend = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const gameId = (req.data ?? {}).gameId;
    if (typeof gameId !== 'string' || !gameId) throw new HttpsError('invalid-argument', 'gameId is required');
    const snap = await db.collection('games').doc(gameId).get();
    const game = snap.data() as OnlineGame | undefined;
    if (!game || !game.players.includes(uid)) throw new HttpsError('permission-denied', 'You can only add players you have played');
    const other = game.players.find((p) => p !== uid)!;
    const profile = await db.runTransaction((tx) => readProfile(tx, other));
    const friend: Friend = { uid: other, name: profile.name, since: Date.now() };
    await friendRef(uid, other).set(friend);
    return friend;
  }),
);

export const removeFriend = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const other = (req.data ?? {}).uid;
    if (typeof other !== 'string' || !other) throw new HttpsError('invalid-argument', 'uid is required');
    await friendRef(uid, other).delete();
    return { ok: true };
  }),
);

/** Invite a friend directly: creates an invite and notifies them. */
export const challengeFriend = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const { uid: other, variant } = (req.data ?? {}) as Record<string, unknown>;
    if (typeof other !== 'string' || !other) throw new HttpsError('invalid-argument', 'uid is required');
    if (!isVariant(variant)) throw new HttpsError('invalid-argument', 'Unknown variant');
    // Their privacy setting decides: everyone (the default), friends only, or no one.
    const [target, friend] = await Promise.all([profileRef(other).get(), friendRef(other, uid).get()]);
    if (!target.exists) throw new HttpsError('not-found', 'No such player');
    if (!canReach((target.data() as Profile).invitable, friend.exists, other === uid)) {
      throw new HttpsError('permission-denied', 'They aren’t taking challenges from you right now');
    }
    const stake = stakeOf(req.data as Record<string, unknown>);
    const sponsor = sponsorOf(req.data as Record<string, unknown>);
    const { host } = stakeShares(stake, sponsor);
    if (host) await requireStake(uid, host);
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = makeInviteCode();
      const ref = db.collection('invites').doc(code);
      const created = await db.runTransaction(async (tx) => {
        const now = Date.now();
        const snap = await tx.get(ref);
        const me = await readProfile(tx, uid);
        if (!inviteCodeFree(snap.exists ? (snap.data() as Invite) : null, now)) return null;
        // Addressed to the friend: it shows in their notifications, and only they can join.
        tx.set(ref, { ...newInvite(code, variant, uid, now, stake, S()), sponsor, guest: other, hostName: me.name });
        return { code, name: me.name };
      });
      if (created) {
        await sendPush(challengeMessage(await tokensOf(other), created.code, created.name, variant));
        return { code: created.code };
      }
    }
    throw new HttpsError('resource-exhausted', 'Could not create an invite, please try again');
  }),
);

/** Coins for a rewarded ad (capped per day; a bigger refill when the player is broke). */
export const claimAdReward = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const out = await db.runTransaction(async (tx) => {
      const now = Date.now();
      const before = await readWallet(tx, uid);
      const wallet = claimAdRewardLogic(before, now, S());
      tx.set(walletRef(uid), wallet);
      const left = adRewardsLeft(wallet, now, S());
      // The same test claimAdReward makes: a broke player with refills left gets a refill.
      const refill = before.coins < minStake(S()) && adRewardsLeft(before, now, S()).refills > 0;
      return { coins: wallet.coins, reward: wallet.coins - before.coins, refill, left: left.ads, refillsLeft: left.refills };
    });
    await recordCampaign([uid], { kind: 'ad' });
    return out;
  }),
);

/** The exact Authorization header value configured in RevenueCat's webhook settings. */
const revenuecatAuth = defineSecret('REVENUECAT_WEBHOOK_AUTH');

const sameSecret = (given: string, expected: string) => {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * RevenueCat calls this for store events. Coin packs are credited here, on the
 * server, never by the app. Events can be delivered more than once, so each
 * event id is recorded and applied only once.
 */
export const revenuecatWebhook = onRequest({ region: REGION, secrets: [revenuecatAuth] }, async (req, res) => {
  await loadSettings();
  const expected = revenuecatAuth.value();
  // Fail closed: no secret configured means no request is trusted.
  if (req.method !== 'POST' || !expected || !sameSecret(req.get('authorization') ?? '', expected)) {
    res.status(401).send('unauthorized');
    return;
  }
  const event = (req.body ?? {}).event as PurchaseEvent | undefined;
  if (!event || typeof event.id !== 'string' || typeof event.app_user_id !== 'string' || typeof event.type !== 'string') {
    res.status(400).send('bad event');
    return;
  }
  const delta = coinsForEvent(event);
  // Purchases made before sign-in carry an anonymous RevenueCat id with no wallet.
  if (delta !== 0 && !event.app_user_id.startsWith('$RCAnonymousID')) {
    const seenRef = db.collection('purchaseEvents').doc(event.id);
    await db.runTransaction(async (tx) => {
      if ((await tx.get(seenRef)).exists) return;
      const wallet = await readWallet(tx, event.app_user_id);
      tx.set(walletRef(event.app_user_id), applyCoins(wallet, delta));
      tx.set(seenRef, {
        type: event.type,
        productId: event.product_id ?? null,
        uid: event.app_user_id,
        delta,
        environment: event.environment ?? null,
        at: Date.now(),
      });
    });
  }
  res.status(200).send('ok');
});

/** RevenueCat v2 secret API key (server only): lets us check Pro status ourselves. */
const revenuecatSecretKey = defineSecret('REVENUECAT_SECRET_API_KEY');

const REVENUECAT_API = 'https://api.revenuecat.com/v2';

async function revenuecatGet(key: string, path: string): Promise<Response> {
  return fetch(`${REVENUECAT_API}${path}`, { headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' } });
}

/**
 * The RevenueCat project and the id of its bao_pro entitlement. A v2 secret key belongs to
 * one project, so both are looked up with the key itself, once per server instance.
 */
let revenuecatIds: Promise<{ project: string; pro: string }> | null = null;
function revenuecatProject(key: string) {
  revenuecatIds ??= (async () => {
    const projects = await revenuecatGet(key, '/projects');
    if (!projects.ok) throw new HttpsError('unavailable', `RevenueCat returned ${projects.status}`);
    const items = ((await projects.json()) as { items?: { id: string }[] }).items ?? [];
    if (items.length !== 1) throw new HttpsError('failed-precondition', 'The RevenueCat key must belong to exactly one project');
    const project = items[0]!.id;
    const ents = await revenuecatGet(key, `/projects/${project}/entitlements?limit=100`);
    if (!ents.ok) throw new HttpsError('unavailable', `RevenueCat returned ${ents.status}`);
    const list = ((await ents.json()) as { items?: { id: string; lookup_key: string }[] }).items ?? [];
    const pro = list.find((e) => e.lookup_key === PRO_ENTITLEMENT)?.id;
    if (!pro) throw new HttpsError('failed-precondition', `RevenueCat has no “${PRO_ENTITLEMENT}” entitlement`);
    return { project, pro };
  })().catch((e) => {
    revenuecatIds = null; // try again on the next call
    throw e;
  });
  return revenuecatIds;
}

/**
 * Re-checks the player's bao_pro entitlement with RevenueCat and stores when it
 * ends. The app calls this after a purchase or restore, and when the store says
 * Pro but the server doesn't know yet. The app's own claim is never trusted.
 */
export const refreshPro = onCall({ region: REGION, secrets: [revenuecatSecretKey] }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const key = revenuecatSecretKey.value();
    // RevenueCat secret keys start with sk_; anything else (e.g. a deploy placeholder) means not set up.
    if (!key?.startsWith('sk_')) throw new HttpsError('failed-precondition', 'Bao Pro isn’t set up on the server yet');
    const { project, pro } = await revenuecatProject(key);
    const res = await revenuecatGet(key, `/projects/${project}/customers/${encodeURIComponent(uid)}/active_entitlements`);
    // 404: RevenueCat has never seen this player, so they have no Pro.
    if (!res.ok && res.status !== 404) throw new HttpsError('unavailable', `RevenueCat returned ${res.status}`);
    const proUntil = res.ok ? proUntilFromEntitlements(await res.json(), pro) : null;
    return db.runTransaction(async (tx) => {
      const wallet = settleExpiredPro({ ...(await readWallet(tx, uid)), proUntil }, Date.now());
      tx.set(walletRef(uid), wallet);
      return { proUntil };
    });
  }),
);

// ——— Play Games ———

/** The OAuth web client the app requests Play Games server auth codes for, and its secret. */
const googleWebClientId = defineString('GOOGLE_WEB_CLIENT_ID', { default: '' });
const googleWebClientSecret = defineSecret('GOOGLE_WEB_CLIENT_SECRET');

/**
 * Links the signed-in player's Play Games account to their Bao account, or, when that Play
 * Games account already belongs to another Bao account (a new phone), returns a custom token
 * to sign in as it.
 */
export const playGamesSignIn = onCall({ region: REGION, secrets: [googleWebClientSecret] }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const clientId = googleWebClientId.value();
    if (!clientId) throw new HttpsError('failed-precondition', 'Play Games sign-in isn’t set up');
    const { playerId } = await playerFromAuthCode((req.data ?? {}).code, clientId, googleWebClientSecret.value());
    const ref = db.collection('pgsPlayers').doc(playerId);
    const decision = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const d = pgsDecision(snap.exists ? (snap.data() as PgsLink) : null, uid);
      if (d.kind === 'link') tx.set(ref, { uid, linkedAt: Date.now() } satisfies PgsLink);
      return d;
    });
    if (decision.kind !== 'switch') return { linked: true as const };
    return { linked: false as const, token: await getAuth().createCustomToken(decision.uid) };
  }),
);

// ——— Admin portal (Hosting /admin): remote settings, for the project's Owners only ———

const emulated = process.env.FUNCTIONS_EMULATOR === 'true';
const projectId = process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT ?? '';
let ownerCache: { emails: string[]; at: number } | null = null;
const OWNER_CACHE_MS = 5 * 60_000;

/** The project's Owners, from its IAM policy (cached for a few minutes). */
async function projectOwners(): Promise<string[]> {
  // The emulator can't read IAM: local testing names its admins in ADMIN_EMAILS.
  if (emulated) return (process.env.ADMIN_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (ownerCache && Date.now() - ownerCache.at < OWNER_CACHE_MS) return ownerCache.emails;
  const { access_token } = await applicationDefault().getAccessToken();
  const res = await fetch(`https://cloudresourcemanager.googleapis.com/v1/projects/${projectId}:getIamPolicy`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!res.ok) {
    console.error('getIamPolicy failed', res.status, await res.text());
    throw new HttpsError('internal', 'Couldn’t check the project’s owners. The functions’ service account needs permission to read the project’s IAM policy (e.g. the Viewer role).');
  }
  ownerCache = { emails: ownersFromPolicy(await res.json()), at: Date.now() };
  return ownerCache.emails;
}

/** Lets the call through only for a project Owner signed in with a verified Google account. */
async function requireOwner(req: CallableRequest): Promise<string> {
  uidOf(req);
  const token = req.auth!.token;
  const email = typeof token.email === 'string' ? token.email.toLowerCase() : '';
  if (!email || token.email_verified !== true) throw new HttpsError('permission-denied', 'Sign in with the Google account that owns this project');
  if (!(await projectOwners()).includes(email)) {
    throw new HttpsError('permission-denied', `${email} isn’t an Owner of ${projectId}. Ask an Owner to add you in the Google Cloud console (IAM).`);
  }
  return email;
}

const shopRef = () => db.collection(SHOP_CONFIG.collection).doc(SHOP_CONFIG.doc);

/** Who's signed in to the portal, once they're confirmed as an Owner. */
export const adminStatus = onCall({ region: REGION }, async (req) => {
  const email = await requireOwner(req);
  return { email, project: projectId };
});

/** The shop catalog to edit: the saved document, or the built-in boards if there's none yet. */
export const adminGetShop = onCall({ region: REGION }, async (req) => {
  await requireOwner(req);
  const snap = await shopRef().get();
  const data = snap.data() as { boards?: unknown; updatedAt?: number; updatedBy?: string } | undefined;
  return {
    boards: Array.isArray(data?.boards) ? data.boards : DEFAULT_BOARDS,
    saved: snap.exists,
    updatedAt: data?.updatedAt ?? null,
    updatedBy: data?.updatedBy ?? null,
  };
});

/**
 * Saves the shop catalog after checking every board. `baseUpdatedAt` is the version the
 * portal loaded: if someone saved since, the save is refused rather than overwriting them.
 */
export const adminSaveShop = onCall({ region: REGION }, async (req) => {
  const email = await requireOwner(req);
  const { boards: list, baseUpdatedAt } = (req.data ?? {}) as { boards?: unknown; baseUpdatedAt?: number | null };
  const { problems, boards } = checkBoards(list);
  if (problems.length) throw new HttpsError('invalid-argument', problems.join('\n'), { problems });
  return db.runTransaction(async (tx) => {
    const current = (await tx.get(shopRef())).data() as { updatedAt?: number } | undefined;
    if ((current?.updatedAt ?? null) !== (baseUpdatedAt ?? null)) {
      throw new HttpsError('aborted', 'The boards were changed since you loaded them. Reload to see the latest, then make your changes again.');
    }
    const updatedAt = Date.now();
    // Plain JSON: Firestore rejects undefined fields.
    tx.set(shopRef(), { boards: JSON.parse(JSON.stringify(boards)), updatedAt, updatedBy: email });
    return { updatedAt, count: boards.length };
  });
});

const settingsRef = () => db.collection(SETTINGS_CONFIG.collection).doc(SETTINGS_CONFIG.doc);

/** The game settings to edit, with what each one means (the portal draws its form from this). */
export const adminGetSettings = onCall({ region: REGION }, async (req) => {
  await requireOwner(req);
  const snap = await settingsRef().get();
  const data = snap.data() as Record<string, unknown> | undefined;
  return {
    spec: SETTINGS_SPEC,
    defaults: DEFAULT_SETTINGS,
    // What the game is using now (saved values, defaults for anything missing or invalid).
    values: parseSettings(data ?? null),
    saved: snap.exists,
    updatedAt: (data?.updatedAt as number | undefined) ?? null,
    updatedBy: (data?.updatedBy as string | undefined) ?? null,
  };
});

/** Saves the game settings after checking every value (refused if someone saved since). */
export const adminSaveSettings = onCall({ region: REGION }, async (req) => {
  const email = await requireOwner(req);
  const { values, baseUpdatedAt } = (req.data ?? {}) as { values?: unknown; baseUpdatedAt?: number | null };
  const { problems, settings } = checkSettings(values);
  if (!settings) throw new HttpsError('invalid-argument', problems.join('\n'), { problems });
  const result = await db.runTransaction(async (tx) => {
    const current = (await tx.get(settingsRef())).data() as { updatedAt?: number } | undefined;
    if ((current?.updatedAt ?? null) !== (baseUpdatedAt ?? null)) {
      throw new HttpsError('aborted', 'The settings were changed since you loaded them. Reload to see the latest, then make your changes again.');
    }
    const updatedAt = Date.now();
    tx.set(settingsRef(), { ...settings, updatedAt, updatedBy: email });
    return { updatedAt };
  });
  live = null; // this instance picks the change up at once; others within SETTINGS_CACHE_MS
  return result;
});

/** How many players own a board (before deleting it, which turns theirs back into Classic). */
export const adminBoardOwners = onCall({ region: REGION }, async (req) => {
  await requireOwner(req);
  const id = (req.data ?? {}).id;
  if (typeof id !== 'string' || !id) throw new HttpsError('invalid-argument', 'Which board?');
  const count = await db.collection('wallets').where('owned', 'array-contains', id).count().get();
  return { owners: count.data().count };
});

/**
 * Stores a texture image (PNG, JPEG or WebP, base64) in Cloud Storage and returns a public
 * link for a board's texture. Files are named by content, so re-uploading is harmless.
 */
export const adminUploadTexture = onCall({ region: REGION, memory: '512MiB' }, async (req) => {
  await requireOwner(req);
  const raw = (req.data ?? {}).data;
  if (typeof raw !== 'string' || !raw) throw new HttpsError('invalid-argument', 'No image');
  const data = Buffer.from(raw, 'base64');
  if (data.length > MAX_TEXTURE_BYTES) {
    throw new HttpsError('invalid-argument', `That image is ${(data.length / 1e6).toFixed(1)} MB; keep textures under ${MAX_TEXTURE_BYTES / 1e6} MB (WebP or JPEG, about 1024 px wide for the wood, 256 px for pits).`);
  }
  const kind = imageKind(data);
  if (!kind) throw new HttpsError('invalid-argument', 'Use a PNG, JPEG or WebP image');
  const noStorage = () => new HttpsError('failed-precondition', 'Cloud Storage isn’t set up: open Storage in the Firebase console and click Get started.');
  let bucket;
  try {
    bucket = getStorage().bucket();
  } catch {
    throw noStorage();
  }
  try {
    return await saveTexture(bucket, data, kind);
  } catch (e) {
    if ((e as { code?: number }).code === 404) throw noStorage();
    throw e;
  }
});

async function saveTexture(bucket: ReturnType<ReturnType<typeof getStorage>['bucket']>, data: Buffer, kind: { ext: string; contentType: string }) {
  const path = texturePath(data, kind.ext);
  const file = bucket.file(path);
  const [exists] = await file.exists();
  let token: string | undefined;
  if (exists) {
    const [meta] = await file.getMetadata();
    token = (meta.metadata?.firebaseStorageDownloadTokens as string | undefined)?.split(',')[0];
  }
  if (!token) {
    token = randomUUID();
    await file.save(data, {
      resumable: false,
      metadata: {
        contentType: kind.contentType,
        cacheControl: 'public, max-age=31536000, immutable',
        metadata: { firebaseStorageDownloadTokens: token },
      },
    });
  }
  return { url: downloadUrl(bucket.name, path, token, process.env.FIREBASE_STORAGE_EMULATOR_HOST), bytes: data.length };
}

// ——— Link previews ———

/** Our own sites: the preview fetches the web app's page from the one asked (and only those). */
const SITES = new Set(['bao-mancala.web.app', 'bao-mancala.firebaseapp.com']);
let indexPage: { html: string; at: number; site: string } | null = null;

/**
 * Hosting sends /join/CODE here so messaging apps show a preview (who's inviting, to which
 * game, with a picture). People get the web app's own page with those tags added; on phones
 * with the app installed, the link opens the app instead (App Links / Universal Links).
 */
export const joinPreview = onRequest({ region: REGION, memory: '256MiB' }, async (req, res) => {
  const forwarded = String(req.get('x-forwarded-host') ?? '').split(',')[0]!.trim();
  const site = SITES.has(forwarded) ? forwarded : 'bao-mancala.web.app';
  const origin = `https://${site}`;
  const code = normalizeCode(req.path.split('/').filter(Boolean).pop() ?? '');
  try {
    if (!indexPage || indexPage.site !== site || Date.now() - indexPage.at > 5 * 60_000) {
      const page = await fetch(`${origin}/index.html`);
      if (!page.ok) throw new Error(`index.html: ${page.status}`);
      indexPage = { html: await page.text(), at: Date.now(), site };
    }
    const snap = code ? await db.collection('invites').doc(code).get() : null;
    const invite = snap?.exists ? (snap.data() as Invite) : null;
    // Only the challenger's name and the game: nothing else about the invite is shown.
    const preview = invitePreview(origin, code, invite ? { hostName: invite.hostName, gameName: variants[invite.variant]?.name } : null);
    // Browsers always re-check (the page names this build's scripts); the CDN may keep it briefly.
    res.set('Cache-Control', 'public, max-age=0, s-maxage=300');
    res.status(200).type('html').send(withPreview(indexPage.html, preview));
  } catch (e) {
    console.warn('join preview failed', e);
    // Still a working page with the preview: the code, and a way into Bao.
    const fallback = `<!DOCTYPE html><html><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /></head><body style="font-family:sans-serif;text-align:center;padding:40px;background:#140b24;color:#f6ecff"><h1>Bao</h1><p>Your invite code is <b>${code}</b>.</p><p><a style="color:#ffc93c" href="${origin}/">Open Bao</a> and enter it under Play with a friend.</p></body></html>`;
    res.status(200).type('html').send(withPreview(fallback, invitePreview(origin, code, null)));
  }
});

// ——— Announcements ———

const announcementsRef = () => db.collection(ANNOUNCEMENTS);

/** Every announcement, newest first, for the admin portal. */
export const adminListAnnouncements = onCall({ region: REGION }, async (req) => {
  await requireOwner(req);
  const snap = await announcementsRef().orderBy('createdAt', 'desc').limit(100).get();
  return { announcements: snap.docs.map((d) => parseAnnouncement(d.id, d.data())).filter(Boolean) };
});

/** Creates (no id) or updates an announcement; checked in full. */
export const adminSaveAnnouncement = onCall({ region: REGION }, async (req) => {
  const email = await requireOwner(req);
  const data = (req.data ?? {}) as Record<string, unknown>;
  const { problems, value } = checkAnnouncement(data);
  if (!value) throw new HttpsError('invalid-argument', problems.join('\n'), { problems });
  const now = Date.now();
  const id = typeof data.id === 'string' && /^[A-Za-z0-9]{1,40}$/.test(data.id) ? data.id : null;
  const ref = id ? announcementsRef().doc(id) : announcementsRef().doc();
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (id && !snap.exists) throw new HttpsError('not-found', 'That announcement was deleted');
    const before = snap.data() ?? {};
    tx.set(ref, { ...value, createdAt: before.createdAt ?? now, pushedAt: before.pushedAt ?? null, updatedAt: now, updatedBy: email });
  });
  return { id: ref.id };
});

export const adminDeleteAnnouncement = onCall({ region: REGION }, async (req) => {
  await requireOwner(req);
  const id = (req.data ?? {}).id;
  if (typeof id !== 'string' || !/^[A-Za-z0-9]{1,40}$/.test(id)) throw new HttpsError('invalid-argument', 'id is required');
  await announcementsRef().doc(id).delete();
  return { ok: true };
});

/**
 * Pushes an announcement to every player with notifications on. The tap opens the
 * announcement's app screen (or the home screen, where the bell shows it with its link).
 */
export const adminPushAnnouncement = onCall({ region: REGION, timeoutSeconds: 300, memory: '512MiB' }, async (req) => {
  await requireOwner(req);
  const id = (req.data ?? {}).id;
  if (typeof id !== 'string' || !/^[A-Za-z0-9]{1,40}$/.test(id)) throw new HttpsError('invalid-argument', 'id is required');
  const snap = await announcementsRef().doc(id).get();
  const a = snap.exists ? parseAnnouncement(id, snap.data()) : null;
  if (!a) throw new HttpsError('not-found', 'No such announcement');
  if (!a.active) throw new HttpsError('failed-precondition', 'Make it active before pushing it');
  const url = isAppLink(a.link) ? a.link : '/';
  let devices = 0;
  let last: FirebaseFirestore.QueryDocumentSnapshot | undefined;
  // Page through every player with push tokens, sending a batch per page.
  for (;;) {
    let q = db.collection('users').orderBy('__name__').limit(400);
    if (last) q = q.startAfter(last);
    const page = await q.get();
    if (page.empty) break;
    const tokens = page.docs.flatMap((d) => (d.data().pushTokens as string[] | undefined) ?? []);
    for (let i = 0; i < tokens.length; i += 450) {
      await sendPush({ to: tokens.slice(i, i + 450), title: a.title, body: a.body, sound: 'default', data: { url } });
    }
    devices += tokens.length;
    last = page.docs[page.docs.length - 1];
    if (page.size < 400) break;
  }
  await snap.ref.update({ pushedAt: Date.now() });
  return { devices };
});

// ——— Coin bags (from RevenueCat) ———

/**
 * The coin bags as RevenueCat has them: every coins_<n> product, the store it's in, whether
 * the app offers it (in the "coins" offering), and its price where RevenueCat knows it (Test
 * Store prices; Play and App Store prices are set in the stores' consoles).
 */
export const adminCoinBags = onCall({ region: REGION, secrets: [revenuecatSecretKey] }, async (req) => {
  await requireOwner(req);
  const key = revenuecatSecretKey.value();
  if (!key?.startsWith('sk_')) throw new HttpsError('failed-precondition', 'RevenueCat isn’t set up on the server (REVENUECAT_SECRET_API_KEY)');
  const { project } = await revenuecatProject(key);
  const get = async <T>(path: string): Promise<T> => {
    const res = await revenuecatGet(key, `/projects/${project}${path}`);
    if (!res.ok) throw new HttpsError('unavailable', `RevenueCat returned ${res.status} for ${path}`);
    return (await res.json()) as T;
  };
  type List<T> = { items: T[] };
  const [apps, products, offerings] = await Promise.all([
    get<List<{ id: string; name: string; type: string }>>('/apps?limit=50'),
    get<List<{ id: string; store_identifier: string; app_id: string; type: string; display_name: string | null; state?: string }>>('/products?limit=200'),
    get<List<{ id: string; lookup_key: string }>>('/offerings?limit=50'),
  ]);
  const coinsOffering = offerings.items.find((o) => o.lookup_key === COINS_OFFERING);
  const offered = new Set<string>();
  if (coinsOffering) {
    const packages = await get<List<{ id: string; lookup_key: string }>>(`/offerings/${coinsOffering.id}/packages?limit=50`);
    const attached = await Promise.all(
      packages.items.map((p) => get<List<{ product: { id: string } } | { id: string }>>(`/packages/${p.id}/products?limit=50`).catch(() => ({ items: [] }))),
    );
    for (const list of attached) for (const item of list.items) offered.add('product' in item ? item.product.id : item.id);
  }
  const appOf = new Map(apps.items.map((a) => [a.id, a]));
  const bags = products.items.filter((p) => coinsForProduct(p.store_identifier) > 0);
  const priced = await Promise.all(
    bags.map(async (p) => {
      const app = appOf.get(p.app_id);
      let prices: { amount_micros: number; currency: string }[] = [];
      if (app?.type === 'test_store') prices = await get<{ amount_micros: number; currency: string }[]>(`/products/${p.id}/test_store_prices`).catch(() => []);
      return {
        productId: p.store_identifier,
        coins: coinsForProduct(p.store_identifier),
        store: app?.name ?? p.app_id,
        storeType: app?.type ?? 'unknown',
        offered: offered.has(p.id),
        archived: p.state === 'archived',
        prices: prices.map((x) => ({ amount: x.amount_micros / 1_000_000, currency: x.currency })),
      };
    }),
  );
  priced.sort((a, b) => a.coins - b.coins || a.store.localeCompare(b.store));
  return { offering: coinsOffering ? COINS_OFFERING : null, bags: priced };
});

// ——— Finding players ———

/**
 * Search for players to challenge: by name (the start of it), exact email, or player id.
 * Only players whose privacy setting lets this player reach them come back, never emails,
 * and each player gets a limited number of searches an hour.
 */
export const findPlayers = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const q = parsePlayerQuery((req.data ?? {}).query);
    if (!q) throw new HttpsError('invalid-argument', 'Type a name, an email or a player id');
    const userRef = db.collection('users').doc(uid);
    await db.runTransaction(async (tx) => {
      const next = countSearch((await tx.get(userRef)).data(), Date.now());
      if (!next) throw new HttpsError('resource-exhausted', 'Too many searches: try again in a while');
      tx.set(userRef, next, { merge: true });
    });
    let candidates: { uid: string; profile: Profile }[] = [];
    if (q.kind === 'email') {
      const user = await getAuth().getUserByEmail(q.email).catch(() => null);
      const snap = user ? await profileRef(user.uid).get() : null;
      if (snap?.exists) candidates = [{ uid: snap.id, profile: snap.data() as Profile }];
    } else if (q.kind === 'id') {
      const snap = await profileRef(q.uid).get();
      if (snap.exists) candidates = [{ uid: snap.id, profile: snap.data() as Profile }];
    } else {
      const snap = await db.collection('profiles').where('nameKey', '>=', q.key).where('nameKey', '<', `${q.key}\uf8ff`).limit(25).get();
      candidates = snap.docs.map((d) => ({ uid: d.id, profile: d.data() as Profile }));
    }
    const friendSnaps = await Promise.all(candidates.map((c) => friendRef(c.uid, uid).get()));
    const players = candidates
      .map((c, i) => ({ ...c, friend: friendSnaps[i]!.exists }))
      .filter((c) => canReach(c.profile.invitable, c.friend, c.uid === uid))
      .slice(0, 10)
      .map((c) => ({ uid: c.uid, name: c.profile.name, friend: c.friend }));
    return { players };
  }),
);

/** The player's own privacy setting: who may find and challenge them. */
export const setPrivacy = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const invitable = (req.data ?? {}).invitable;
    if (!INVITABLE.includes(invitable as Invitable)) throw new HttpsError('invalid-argument', 'Pick everyone, friends or no one');
    await db.runTransaction(async (tx) => {
      const profile = await readProfile(tx, uid);
      tx.set(profileRef(uid), { ...profile, invitable });
    });
    return { invitable };
  }),
);

// ——— Reward campaigns ———

let campaignCache: { at: number; list: Announcement[] } | null = null;

/** Live announcements that carry a reward (cached briefly: events are frequent, campaigns rare). */
async function liveCampaigns(): Promise<Announcement[]> {
  if (!campaignCache || Date.now() - campaignCache.at > 60_000) {
    const snap = await announcementsRef().where('active', '==', true).limit(50).get();
    const list = snap.docs.map((d) => parseAnnouncement(d.id, d.data())).filter((a): a is Announcement => !!a?.reward);
    campaignCache = { at: Date.now(), list };
  }
  const now = Date.now();
  return campaignCache.list.filter((a) => isLive(a, now));
}

const campaignRef = (uid: string, id: string) => db.collection('users').doc(uid).collection('campaigns').doc(id);

/**
 * Counts an event toward every live campaign with a matching task, for each player. Best
 * effort: a failure here must never fail the game, ad or bonus that triggered it.
 */
async function recordCampaign(uids: string[], event: CampaignEvent): Promise<void> {
  try {
    const campaigns = await liveCampaigns();
    const writes: Promise<unknown>[] = [];
    for (const c of campaigns) {
      const hits = matchingTasks(c.reward!, event);
      if (!hits.length) continue;
      const counts = Object.fromEntries(hits.map((i) => [String(i), FieldValue.increment(1)]));
      for (const uid of uids) writes.push(campaignRef(uid, c.id).set({ counts }, { merge: true }));
    }
    await Promise.all(writes);
  } catch (e) {
    console.warn('campaign progress failed', e);
  }
}

/** Pays a campaign's reward once its tasks are done: checked here, and only once per player. */
export const claimCampaignReward = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const id = (req.data ?? {}).id;
    if (typeof id !== 'string' || !/^[A-Za-z0-9]{1,40}$/.test(id)) throw new HttpsError('invalid-argument', 'id is required');
    return db.runTransaction(async (tx) => {
      const [asnap, psnap, wallet] = await Promise.all([tx.get(announcementsRef().doc(id)), tx.get(campaignRef(uid, id)), readWallet(tx, uid)]);
      const a = asnap.exists ? parseAnnouncement(id, asnap.data()) : null;
      if (!a?.reward) throw new HttpsError('not-found', 'That reward isn’t available');
      if (!isLive(a, Date.now())) throw new HttpsError('failed-precondition', 'That campaign has ended');
      const progress = psnap.data() as { counts?: Record<string, number>; claimedAt?: number | null } | undefined;
      if (progress?.claimedAt) throw new HttpsError('already-exists', 'You already claimed this reward');
      if (!campaignComplete(a.reward, { counts: progress?.counts ?? {} })) throw new HttpsError('failed-precondition', 'Finish the tasks first');
      const now = Date.now();
      tx.set(walletRef(uid), { ...wallet, coins: wallet.coins + a.reward.coins });
      tx.set(campaignRef(uid, id), { counts: progress?.counts ?? {}, claimedAt: now }, { merge: true });
      return { coins: wallet.coins + a.reward.coins, reward: a.reward.coins };
    });
  }),
);

