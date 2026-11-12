import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Transaction } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import {
  applySubmittedMove,
  claimTimeout as claimTimeoutLogic,
  GameError,
  isVariant,
  newGame,
  OnlineGame,
  pairOrWait,
  QueueTicket,
  resign as resignLogic,
} from './logic';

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
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new GameError('not-found', 'No such game');
    const next = fn(snap.data() as OnlineGame, tx);
    tx.set(ref, next);
    return { seq: next.seq, status: next.status };
  });
}

/** Make a move. The server runs the same rules engine, so clients can't cheat. */
export const submitMove = onCall({ region: REGION }, (req) =>
  guard(() => {
    const uid = uidOf(req);
    const { gameId, move, expectedSeq } = (req.data ?? {}) as Record<string, unknown>;
    return updateGame(gameId, (g) => applySubmittedMove(g, uid, move, expectedSeq, Date.now()));
  }),
);

export const resign = onCall({ region: REGION }, (req) =>
  guard(() => {
    const uid = uidOf(req);
    return updateGame((req.data ?? {}).gameId, (g) => resignLogic(g, uid, Date.now()));
  }),
);

/** Either player can end the game once the mover's clock runs out. */
export const claimTimeout = onCall({ region: REGION }, (req) =>
  guard(() => {
    const uid = uidOf(req);
    return updateGame((req.data ?? {}).gameId, (g) => {
      if (!g.players.includes(uid)) throw new GameError('permission-denied', 'You are not playing in this game');
      return claimTimeoutLogic(g, Date.now());
    });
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
