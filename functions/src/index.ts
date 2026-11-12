import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Transaction } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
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
import { addToken, friendJoinedMessage, isExpoPushToken, rematchMessage, sendPush, yourTurnMessage } from './push';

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

/** Load a game in a transaction, transform it, write it back. */
async function updateGame(gameId: unknown, fn: (g: OnlineGame, tx: Transaction) => OnlineGame) {
  if (typeof gameId !== 'string' || !gameId) throw new HttpsError('invalid-argument', 'gameId is required');
  const ref = db.collection('games').doc(gameId);
  const { before, next } = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new GameError('not-found', 'No such game');
    const before = snap.data() as OnlineGame;
    const next = fn(before, tx);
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
      tx.set(gameRef, newGame(variant, outcome.opponent, uid, now));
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
      tx.set(gameRef, newGame(invite.variant, invite.host, uid, now));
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
      tx.set(nextRef, outcome.next);
      tx.set(ref, { ...outcome.game, rematchGameId: nextRef.id });
      return { started: true as const, gameId: nextRef.id, next: outcome.next };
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
      db.runTransaction(async (tx) => {
        const snap = await tx.get(d.ref);
        const g = snap.data() as OnlineGame | undefined;
        if (g && g.status === 'active' && g.turnDeadline < Date.now()) tx.set(d.ref, claimTimeoutLogic(g, Date.now()));
      }),
    ),
  );
});
