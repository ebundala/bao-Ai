/**
 * End-to-end test against the Firebase emulators (auth, firestore, functions).
 * Run with: pnpm --dir functions test:emulator
 */
import { deleteApp, FirebaseApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, limit, orderBy, query, setDoc } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { readFileSync } from 'node:fs';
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

  it('settles ratings, stats and coins when a game ends; profiles are public, wallets private', async () => {
    const ann = await player('ann');
    const ben = await player('ben');
    await ann.call('setName', { name: '  Ann   Juma ' });
    expect(await errorCode(ben.call('setName', { name: '<b>' }))).toBe('functions/invalid-argument');

    await ann.call('joinQueue', { variant: 'oware' });
    const { gameId } = await ben.call<{ gameId: string }>('joinQueue', { variant: 'oware' });
    const g = (await getDoc(doc(ann.db, 'games', gameId))).data() as OnlineGame;
    const annSeat = g.players.indexOf(ann.uid);
    expect(g.names?.[annSeat]).toBe('Ann Juma');
    expect(g.ratings).toEqual([1200, 1200]);

    await ben.call('resign', { gameId });
    const end = (await getDoc(doc(ann.db, 'games', gameId))).data() as OnlineGame;
    expect(end.ratingDelta?.[annSeat]).toBe(16);

    const annProfile = (await getDoc(doc(ben.db, 'profiles', ann.uid))).data();
    expect(annProfile?.ratings.oware).toBe(1216);
    expect(annProfile?.stats.oware).toEqual({ played: 1, won: 1, drawn: 0 });
    expect((await getDoc(doc(ann.db, 'wallets', ann.uid))).data()?.coins).toBe(20);
    expect(await errorCode(getDoc(doc(ben.db, 'wallets', ann.uid)))).toBe('permission-denied');

    // Leaderboard query works on the public profiles.
    const top = await getDocs(query(collection(ben.db, 'profiles'), orderBy('ratings.oware', 'desc'), limit(10)));
    expect(top.docs[0]?.id).toBe(ann.uid);

    // Daily bonus once; shop checks the balance.
    expect(await ann.call('claimDailyBonus', {})).toEqual({ coins: 70 });
    expect(await errorCode(ann.call('claimDailyBonus', {}))).toBe('functions/failed-precondition');
    expect(await errorCode(ann.call('buyTheme', { theme: 'savanna' }))).toBe('functions/failed-precondition');
    expect(await ann.call('equipTheme', { theme: 'classic' })).toEqual({ equipped: 'classic' });

    // Friends: only opponents you've played, list is private.
    const cal = await player('cal');
    expect(await errorCode(cal.call('addFriend', { gameId }))).toBe('functions/permission-denied');
    expect(await ann.call('addFriend', { gameId })).toMatchObject({ uid: ben.uid });
    expect((await getDoc(doc(ann.db, 'friends', ann.uid, 'list', ben.uid))).exists()).toBe(true);
    expect(await errorCode(getDoc(doc(ben.db, 'friends', ann.uid, 'list', ben.uid)))).toBe('permission-denied');
    const { code } = await ann.call<{ code: string }>('challengeFriend', { uid: ben.uid, variant: 'kalah' });
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    expect(await errorCode(cal.call('challengeFriend', { uid: ben.uid, variant: 'kalah' }))).toBe(
      'functions/permission-denied',
    );
  });

  it('pays capped ad rewards and credits coin packs from RevenueCat exactly once', async () => {
    const dee = await player('dee');
    expect(await dee.call('claimAdReward', {})).toEqual({ coins: 25, left: 4 });

    const secret = readFileSync(new URL('../../.secret.local', import.meta.url), 'utf8').match(/REVENUECAT_WEBHOOK_AUTH=(.*)/)![1]!.trim();
    const url = 'http://127.0.0.1:5001/demo-bao/europe-west1/revenuecatWebhook';
    const post = (auth: string, event: object) =>
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: auth },
        body: JSON.stringify({ api_version: '1.0', event }),
      }).then((r) => r.status);
    const buy = { id: 'evt-1', type: 'NON_RENEWING_PURCHASE', app_user_id: dee.uid, product_id: 'coins_500' };
    const coins = async () => (await getDoc(doc(dee.db, 'wallets', dee.uid))).data()?.coins;

    expect(await post('wrong', buy)).toBe(401);
    expect(await coins()).toBe(25);
    expect(await post(secret, buy)).toBe(200);
    expect(await post(secret, buy)).toBe(200); // retried delivery
    expect(await coins()).toBe(525);
    expect(await post(secret, { ...buy, id: 'evt-2', type: 'CANCELLATION' })).toBe(200);
    expect(await coins()).toBe(25);
    expect(await post(secret, { nonsense: true })).toBe(400);
  });

  it('cannot become Pro without a server-verified RevenueCat entitlement', async () => {
    const eli = await player('eli');
    // No REVENUECAT_SECRET_API_KEY in the emulator: refreshPro refuses rather than trusting the app.
    expect(await errorCode(eli.call('refreshPro', {}))).toBe('functions/failed-precondition');
    expect(await errorCode(eli.call('equipTheme', { theme: 'gold' }))).toBe('functions/failed-precondition');
  });

  it('requires sign-in and a valid variant', async () => {
    const frank = await player('frank');
    expect(await errorCode(frank.call('joinQueue', { variant: 'chess' }))).toBe('functions/invalid-argument');
  });
});
