import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Transaction } from 'firebase-admin/firestore';
import { timingSafeEqual } from 'node:crypto';
import { defineSecret } from 'firebase-functions/params';
import { CallableRequest, HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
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
  AD_REWARDS_PER_DAY,
  Friend,
  Profile,
  VariantId,
  Wallet,
} from '@bao/engine';
import {
  applyCoins,
  buyTheme as buyThemeLogic,
  claimAdReward as claimAdRewardLogic,
  coinsForEvent,
  proUntilFromSubscriber,
  PurchaseEvent,
  settleExpiredPro,
  claimDaily,
  defaultProfile,
  defaultWallet,
  equipTheme as equipThemeLogic,
  ratingOf,
  settleGame,
  validateName,
} from './progress';
import {
  addToken,
  challengeMessage,
  friendJoinedMessage,
  isExpoPushToken,
  rematchMessage,
  sendPush,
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

/** Turn engine/game errors into callable errors the client can show. */
async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof GameError) throw new HttpsError(e.code, e.message);
    throw e;
  }
}

const profileRef = (uid: string) => db.collection('profiles').doc(uid);
const walletRef = (uid: string) => db.collection('wallets').doc(uid);

/** Read a profile inside a transaction, falling back to a fresh default. */
async function readProfile(tx: Transaction, uid: string): Promise<Profile> {
  const snap = await tx.get(profileRef(uid));
  return snap.exists ? (snap.data() as Profile) : defaultProfile(uid, Date.now());
}

async function readWallet(tx: Transaction, uid: string): Promise<Wallet> {
  const snap = await tx.get(walletRef(uid));
  return settleExpiredPro(snap.exists ? (snap.data() as Wallet) : defaultWallet(), Date.now());
}

/**
 * A new game with both players' names and ratings filled in.
 * Reads profiles, so call it before any writes in the transaction.
 */
async function seatedGame(tx: Transaction, variant: VariantId, a: string, b: string, now: number, random?: () => number) {
  const game = newGame(variant, a, b, now, random);
  const [p0, p1] = await Promise.all(game.players.map((uid) => readProfile(tx, uid)));
  return {
    ...game,
    names: [p0!.name, p1!.name] as [string, string],
    ratings: [ratingOf(p0!, variant), ratingOf(p1!, variant)] as [number, number],
  };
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
      const [p0, p1, w0, w1] = await Promise.all([
        readProfile(tx, next.players[0]),
        readProfile(tx, next.players[1]),
        readWallet(tx, next.players[0]),
        readWallet(tx, next.players[1]),
      ]);
      const settled = settleGame(next, [p0, p1]);
      next = { ...next, ratingDelta: settled.ratingDelta };
      tx.set(profileRef(next.players[0]), settled.profiles[0]);
      tx.set(profileRef(next.players[1]), settled.profiles[1]);
      tx.set(walletRef(next.players[0]), { ...w0, coins: w0.coins + settled.coins[0] });
      tx.set(walletRef(next.players[1]), { ...w1, coins: w1.coins + settled.coins[1] });
    }
    tx.set(ref, next);
    return { before, next };
  });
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
    const queueRef = db.collection('queues').doc(variant);

    return db.runTransaction(async (tx) => {
      const now = Date.now();
      const snap = await tx.get(queueRef);
      const outcome = pairOrWait(snap.exists ? (snap.data() as QueueTicket) : null, uid, now);
      if (outcome.kind === 'wait') {
        tx.set(queueRef, outcome.ticket);
        tx.set(db.collection('tickets').doc(uid), { variant, gameId: null, since: now });
        return { waiting: true as const, since: now };
      }
      const gameRef = db.collection('games').doc();
      const game = await seatedGame(tx, variant, outcome.opponent, uid, now);
      tx.set(gameRef, game);
      tx.delete(queueRef);
      tx.set(db.collection('tickets').doc(outcome.opponent), { variant, gameId: gameRef.id, since: now });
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
    const queueRef = db.collection('queues').doc(variant);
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
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = makeInviteCode();
      const ref = db.collection('invites').doc(code);
      const created = await db.runTransaction(async (tx) => {
        const now = Date.now();
        const snap = await tx.get(ref);
        if (!inviteCodeFree(snap.exists ? (snap.data() as Invite) : null, now)) return null;
        const invite = newInvite(code, variant, uid, now);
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
      const gameRef = db.collection('games').doc();
      tx.set(gameRef, await seatedGame(tx, invite.variant, invite.host, uid, now));
      tx.update(ref, { gameId: gameRef.id });
      return { gameId: gameRef.id, invite };
    });
    await sendPush(friendJoinedMessage(await tokensOf(invite.host), gameId, invite.variant));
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
        tx.set(ref, outcome.game);
        return { started: false as const, opponent: outcome.game.players.find((p) => p !== uid)! };
      }
      const nextRef = db.collection('games').doc();
      // Swap seats: the previous North moves first.
      const fresh = await seatedGame(tx, outcome.next.variant, outcome.next.players[0], outcome.next.players[1], Date.now(), () => 0);
      tx.set(nextRef, fresh);
      tx.set(ref, { ...outcome.game, rematchGameId: nextRef.id });
      return { started: true as const, gameId: nextRef.id, next: fresh };
    });
    if (out.started) {
      const first = out.next.players[0];
      if (first !== uid) await sendPush(rematchMessage(await tokensOf(first), out.gameId, out.next.variant));
      return { gameId: out.gameId };
    }
    return { gameId: null };
  }),
);

/** Save this device's Expo push token so we can send "your turn" notifications. */
export const registerPushToken = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const token = (req.data ?? {}).token;
    if (!isExpoPushToken(token)) throw new HttpsError('invalid-argument', 'Not an Expo push token');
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
  const now = Date.now();
  const overdue = await db
    .collection('games')
    .where('status', '==', 'active')
    .where('turnDeadline', '<', now)
    .limit(200)
    .get();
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
      tx.set(profileRef(uid), { ...profile, name });
    });
    return { name };
  }),
);

/** Free coins once per (UTC) day. */
export const claimDailyBonus = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    return db.runTransaction(async (tx) => {
      const wallet = claimDaily(await readWallet(tx, uid), Date.now());
      tx.set(walletRef(uid), wallet);
      return { coins: wallet.coins };
    });
  }),
);

export const buyTheme = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    return db.runTransaction(async (tx) => {
      const wallet = buyThemeLogic(await readWallet(tx, uid), (req.data ?? {}).theme);
      tx.set(walletRef(uid), wallet);
      return { coins: wallet.coins, equipped: wallet.equipped };
    });
  }),
);

export const equipTheme = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    return db.runTransaction(async (tx) => {
      const wallet = equipThemeLogic(await readWallet(tx, uid), (req.data ?? {}).theme);
      tx.set(walletRef(uid), wallet);
      return { equipped: wallet.equipped };
    });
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
    if (!(await friendRef(uid, other).get()).exists) throw new HttpsError('permission-denied', 'Add them as a friend first');
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = makeInviteCode();
      const ref = db.collection('invites').doc(code);
      const created = await db.runTransaction(async (tx) => {
        const now = Date.now();
        const snap = await tx.get(ref);
        const me = await readProfile(tx, uid);
        if (!inviteCodeFree(snap.exists ? (snap.data() as Invite) : null, now)) return null;
        tx.set(ref, newInvite(code, variant, uid, now));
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

/** Coins for a rewarded ad (capped per day). */
export const claimAdReward = onCall({ region: REGION }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    return db.runTransaction(async (tx) => {
      const wallet = claimAdRewardLogic(await readWallet(tx, uid), Date.now());
      tx.set(walletRef(uid), wallet);
      return { coins: wallet.coins, left: Math.max(0, AD_REWARDS_PER_DAY - (wallet.adCount ?? 0)) };
    });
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

/** RevenueCat secret API key (server only): lets us check Pro status ourselves. */
const revenuecatSecretKey = defineSecret('REVENUECAT_SECRET_API_KEY');

/**
 * Re-checks the player's bao_pro entitlement with RevenueCat and stores when it
 * ends. The app calls this after a purchase or restore, and when the store says
 * Pro but the server doesn't know yet. The app's own claim is never trusted.
 */
export const refreshPro = onCall({ region: REGION, secrets: [revenuecatSecretKey] }, (req) =>
  guard(async () => {
    const uid = uidOf(req);
    const key = revenuecatSecretKey.value();
    if (!key) throw new HttpsError('failed-precondition', 'Bao Pro isn’t set up on the server yet');
    const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(uid)}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
    });
    if (!res.ok) throw new HttpsError('unavailable', `RevenueCat returned ${res.status}`);
    const proUntil = proUntilFromSubscriber(await res.json());
    return db.runTransaction(async (tx) => {
      const wallet = settleExpiredPro({ ...(await readWallet(tx, uid)), proUntil }, Date.now());
      tx.set(walletRef(uid), wallet);
      return { proUntil };
    });
  }),
);
