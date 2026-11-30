/**
 * Chat and leagues, end to end against the emulators. A separate file (and emulator session)
 * from online.test.ts: each function the tests call starts its own worker.
 */
import { collection, doc, getDoc, getDocs, orderBy, query, setDoc } from 'firebase/firestore';
import { describe, expect, it } from 'vitest';
import type { OnlineGame } from '../../src/logic';
import { errorCode, player } from './helpers';

describe('chat and leagues', () => {
  it('lets the two players chat, privately and only through the server', async () => {
    const host = await player('chatHost');
    const guest = await player('chatGuest');
    const snoop = await player('chatSnoop');
    const { code } = await host.call<{ code: string }>('createInvite', { variant: 'kalah' });
    const { gameId } = await guest.call<{ gameId: string }>('joinInvite', { code });

    expect(await host.call('sendChat', { gameId, text: '  Good luck!  ' })).toEqual({ ok: true });
    expect(await guest.call('sendChat', { gameId, quick: 'thanks' })).toEqual({ ok: true });
    // Too fast, outsiders, made-up phrases.
    expect(await errorCode(host.call('sendChat', { gameId, text: 'again' }))).toBe('functions/failed-precondition');
    expect(await errorCode(snoop.call('sendChat', { gameId, text: 'hi' }))).toBe('functions/permission-denied');
    expect(await errorCode(guest.call('sendChat', { gameId, quick: 'rude' }))).toBe('functions/invalid-argument');

    const chat = collection(guest.db, 'games', gameId, 'chat');
    const msgs = (await getDocs(query(chat, orderBy('at')))).docs.map((d) => d.data());
    expect(msgs.map((m) => m.text ?? m.quick)).toEqual(['Good luck!', 'thanks']);
    expect(msgs[0]!.uid).toBe(host.uid);

    expect(await errorCode(getDocs(collection(snoop.db, 'games', gameId, 'chat')))).toBe('permission-denied');
    expect(await errorCode(setDoc(doc(host.db, 'games', gameId, 'chat', 'x'), { uid: host.uid, text: 'forged', at: 1 }))).toBe(
      'permission-denied',
    );
    expect(await errorCode(getDoc(doc(host.db, 'games', gameId, 'chatMeta', host.uid)))).toBe('permission-denied');
  });

  it('runs a league among friends: fees in, round robin, top three share the pool', async () => {
    const host = await player('leagueHost');
    const ali = await player('leagueAli');
    const bea = await player('leagueBea');
    const out = await player('leagueOut');
    const wallet = async (p: Awaited<ReturnType<typeof player>>) => (await getDoc(doc(p.db, 'wallets', p.uid))).data()?.coins;

    const { leagueId, code } = await host.call<{ leagueId: string; code: string }>('createLeague', {
      name: 'Friday Bao',
      variant: 'kalah',
      fee: 10,
      days: 3,
    });
    expect(await wallet(host)).toBe(90);
    expect(await errorCode(host.call('startLeague', { leagueId }))).toBe('functions/failed-precondition'); // too few
    await ali.call('joinLeague', { code });
    await bea.call('joinLeague', { code: code.toLowerCase() });
    expect(await errorCode(ali.call('joinLeague', { code }))).toBe('functions/failed-precondition');
    expect(await errorCode(ali.call('startLeague', { leagueId }))).toBe('functions/permission-denied');
    expect(await errorCode(getDoc(doc(out.db, 'leagues', leagueId)))).toBe('permission-denied');
    await host.call('startLeague', { leagueId });

    const league = async () => (await getDoc(doc(host.db, 'leagues', leagueId))).data() as any;
    const l = await league();
    expect(l.status).toBe('running');
    expect(l.fixtures).toHaveLength(3);
    const by = { [host.uid]: host, [ali.uid]: ali, [bea.uid]: bea };
    // Host beats everyone; Ali beats Bea.
    const rank = [host.uid, ali.uid, bea.uid];
    for (let i = 0; i < 3; i++) {
      const f = (await league()).fixtures[i];
      const [a, b] = [by[f.a]!, by[f.b]!];
      const { code: c } = await a.call<{ code: string }>('challengeFixture', { leagueId, fixture: i });
      expect(await errorCode(out.call('joinInvite', { code: c }))).toBe('functions/permission-denied');
      // Challenging back hands over the waiting code instead of a second invite.
      expect(await b.call('challengeFixture', { leagueId, fixture: i })).toEqual({ code: c, join: true });
      const { gameId } = await b.call<{ gameId: string }>('joinInvite', { code: c });
      const g = (await getDoc(doc(a.db, 'games', gameId))).data() as OnlineGame;
      expect(g.players[0]).toBe(f.a);
      expect(g.stake).toBe(0);
      expect(g.league).toEqual({ id: leagueId, fixture: i });
      const loser = rank.indexOf(f.a) > rank.indexOf(f.b) ? a : b;
      await loser.call('resign', { gameId });
    }

    const done = await league();
    expect(done.status).toBe('finished');
    // Fees 30 less the 10% cut: a pool of 27, shared 14 / 8 / 5.
    expect(done.prizes).toEqual({ [host.uid]: 14, [ali.uid]: 8, [bea.uid]: 5 });
    expect(await wallet(host)).toBe(104);
    expect(await wallet(ali)).toBe(98);
    expect(await wallet(bea)).toBe(95);
  });

  it('refunds when a player leaves an open league, and everyone when the host calls it off', async () => {
    const host = await player('lh2');
    const ali = await player('la2');
    const { leagueId, code } = await host.call<{ leagueId: string; code: string }>('createLeague', {
      name: 'Quick one',
      variant: 'oware',
      fee: 50,
      days: 7,
    });
    await ali.call('joinLeague', { code });
    expect((await getDoc(doc(ali.db, 'wallets', ali.uid))).data()?.coins).toBe(50);
    await ali.call('leaveLeague', { leagueId });
    expect((await getDoc(doc(ali.db, 'wallets', ali.uid))).data()?.coins).toBe(100);
    await host.call('leaveLeague', { leagueId });
    expect((await getDoc(doc(host.db, 'wallets', host.uid))).data()?.coins).toBe(100);
    expect((await getDoc(doc(host.db, 'leagues', leagueId))).data()?.status).toBe('cancelled');
  });

});
