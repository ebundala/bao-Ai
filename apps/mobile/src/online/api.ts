import type { Invite, Move, OnlineGame, Ticket, VariantId } from '@bao/engine';
import { doc, onSnapshot } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { firebase } from './firebase';

const call = <Req, Res>(name: string) => (data: Req) =>
  httpsCallable<Req, Res>(firebase().fns, name)(data).then((r) => r.data);

export const joinQueue = call<
  { variant: VariantId },
  { waiting: true; since: number } | { waiting: false; gameId: string }
>('joinQueue');
export const leaveQueue = call<{ variant: VariantId }, { ok: true }>('leaveQueue');
export const submitMove = call<{ gameId: string; move: Move; expectedSeq: number }, { seq: number; status: string }>(
  'submitMove',
);
export const resign = call<{ gameId: string }, { seq: number }>('resign');
export const claimTimeout = call<{ gameId: string }, { seq: number }>('claimTimeout');
export const createInvite = call<{ variant: VariantId }, { code: string; expiresAt: number }>('createInvite');
export const joinInvite = call<{ code: string }, { gameId: string }>('joinInvite');
export const cancelInvite = call<{ code: string }, { ok: true }>('cancelInvite');
export const requestRematch = call<{ gameId: string }, { gameId: string | null }>('requestRematch');
export const registerPushToken = call<{ token: string }, { ok: true }>('registerPushToken');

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
      return 'Can’t reach the game server. Check your connection.';
    case 'functions/aborted':
      return 'The game moved on. Updating…';
    default:
      return err.message || 'Something went wrong';
  }
}
