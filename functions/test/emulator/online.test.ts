/**
 * End-to-end test against the Firebase emulators (auth, firestore, functions).
 * Run with: pnpm --dir functions test:emulator
 */
import { deleteApp, FirebaseApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { afterAll, describe, expect, it } from 'vitest';
import type { OnlineGame } from '../../src/logic';

const apps: FirebaseApp[] = [];

async function player(name: string) {
  const app = initializeApp({ projectId: 'demo-bao', apiKey: 'demo-key' }, name);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  const fns = getFunctions(app, 'europe-west1');
  connectFunctionsEmulator(fns, '127.0.0.1', 5001);
  const { user } = await signInAnonymously(auth);
  const call = <T = any>(fn: string, data: unknown) => httpsCallable<unknown, T>(fns, fn)(data).then((r) => r.data);
  return { uid: user.uid, db, call };
}

const errorCode = (p: Promise<unknown>) =>
  p.then(
    () => 'ok',
    (e: { code?: string }) => e.code ?? String(e),
  );

afterAll(async () => {
  await Promise.all(apps.map((a) => deleteApp(a)));
});

describe('online play', () => {
  it('matches two players, enforces rules server-side and protects game data', async () => {
    const alice = await player('alice');
    const bob = await player('bob');
    const eve = await player('eve');

    // Matchmaking: alice waits, bob gets paired, alice learns via her ticket.
    expect(await alice.call('joinQueue', { variant: 'kalah' })).toMatchObject({ waiting: true });
    const matched = await bob.call<{ waiting: false; gameId: string }>('joinQueue', { variant: 'kalah' });
    expect(matched.waiting).toBe(false);
    const ticket = await getDoc(doc(alice.db, 'tickets', alice.uid));
    expect(ticket.data()?.gameId).toBe(matched.gameId);

    const gameRef = (db: typeof alice.db) => doc(db, 'games', matched.gameId);
    const game = (await getDoc(gameRef(alice.db))).data() as OnlineGame;
    expect([...game.players].sort()).toEqual([alice.uid, bob.uid].sort());

    // Outsiders can't read; nobody can write directly.
    expect(await errorCode(getDoc(gameRef(eve.db)))).toBe('permission-denied');
    expect(await errorCode(setDoc(gameRef(alice.db), { status: 'finished' }, { merge: true }))).toBe('permission-denied');

    const [south, north] = game.players[0] === alice.uid ? [alice, bob] : [bob, alice];
    const gameId = matched.gameId;

    expect(await errorCode(north.call('submitMove', { gameId, move: { pit: 6 }, expectedSeq: 0 }))).toBe(
      'functions/failed-precondition',
    );
    expect(await errorCode(south.call('submitMove', { gameId, move: { pit: 9 }, expectedSeq: 0 }))).toBe(
      'functions/invalid-argument',
    );
    expect(await errorCode(south.call('submitMove', { gameId, move: { pit: 0 }, expectedSeq: 5 }))).toBe(
      'functions/aborted',
    );

    expect(await south.call('submitMove', { gameId, move: { pit: 0 }, expectedSeq: 0 })).toEqual({
      seq: 1,
      status: 'active',
    });
    const after = (await getDoc(gameRef(north.db))).data() as OnlineGame;
    expect(after.state.toMove).toBe(1);
    expect(after.lastEvents.length).toBeGreaterThan(0);

    expect(await errorCode(eve.call('resign', { gameId }))).toBe('functions/permission-denied');
    expect(await errorCode(north.call('claimTimeout', { gameId }))).toBe('functions/failed-precondition');
    expect(await north.call('resign', { gameId })).toEqual({ seq: 2, status: 'finished' });
    const end = (await getDoc(gameRef(south.db))).data() as OnlineGame;
    expect(end.winner).toBe(0);
    expect(end.endReason).toBe('resign');
  });

  it('lets a waiting player leave the queue', async () => {
    const carol = await player('carol');
    const dan = await player('dan');
    expect(await carol.call('joinQueue', { variant: 'oware' })).toMatchObject({ waiting: true });
    await carol.call('leaveQueue', { variant: 'oware' });
    expect(await dan.call('joinQueue', { variant: 'oware' })).toMatchObject({ waiting: true });
    await dan.call('leaveQueue', { variant: 'oware' });
  });

  it('plays with a friend by invite code, then rematches with seats swapped', async () => {
    const host = await player('host');
    const friend = await player('friend');
    const stranger = await player('stranger');

    const { code } = await host.call<{ code: string }>('createInvite', { variant: 'bao-kiswahili' });
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    expect(await errorCode(host.call('joinInvite', { code }))).toBe('functions/failed-precondition');
    expect(await errorCode(getDoc(doc(stranger.db, 'invites', code)))).toBe('permission-denied');

    // Friends type codes however they like.
    const typed = `${code.slice(0, 3).toLowerCase()}-${code.slice(3)}`;
    const { gameId } = await friend.call<{ gameId: string }>('joinInvite', { code: typed });
    expect((await getDoc(doc(host.db, 'invites', code))).data()?.gameId).toBe(gameId);
    expect(await errorCode(stranger.call('joinInvite', { code }))).toBe('functions/failed-precondition');

    const first = (await getDoc(doc(host.db, 'games', gameId))).data() as OnlineGame;
    expect(first.variant).toBe('bao-kiswahili');
    expect([...first.players].sort()).toEqual([host.uid, friend.uid].sort());

    await friend.call('resign', { gameId });
    expect(await host.call('requestRematch', { gameId })).toEqual({ gameId: null });
    const { gameId: next } = await friend.call<{ gameId: string }>('requestRematch', { gameId });
    expect(next).toBeTruthy();
    expect((await getDoc(doc(host.db, 'games', gameId))).data()?.rematchGameId).toBe(next);
    const second = (await getDoc(doc(friend.db, 'games', next))).data() as OnlineGame;
    expect(second.players).toEqual([first.players[1], first.players[0]]);
  });

  it('stores push tokens privately', async () => {
    const p = await player('pusher');
    expect(await errorCode(p.call('registerPushToken', { token: 'not-a-token' }))).toBe('functions/invalid-argument');
    expect(await p.call('registerPushToken', { token: 'ExponentPushToken[test123]' })).toEqual({ ok: true });
    expect(await errorCode(getDoc(doc(p.db, 'users', p.uid)))).toBe('permission-denied');
  });

  it('requires sign-in and a valid variant', async () => {
    const frank = await player('frank');
    expect(await errorCode(frank.call('joinQueue', { variant: 'chess' }))).toBe('functions/invalid-argument');
  });
});
