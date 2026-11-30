import { describe, expect, it } from 'vitest';
import { pgsDecision, playerFromAuthCode } from '../../src/playGames';

const json = (status: number, body: object) => new Response(JSON.stringify(body), { status });

describe('play games', () => {
  it('links a new player, keeps a known one, and switches to the account a player already has', () => {
    expect(pgsDecision(null, 'me')).toEqual({ kind: 'link' });
    expect(pgsDecision({ uid: 'me', linkedAt: 1 }, 'me')).toEqual({ kind: 'same' });
    expect(pgsDecision({ uid: 'old', linkedAt: 1 }, 'me')).toEqual({ kind: 'switch', uid: 'old' });
  });

  it('exchanges the server auth code for the player id', async () => {
    const calls: string[] = [];
    const fetcher = (async (url: string) => {
      calls.push(url);
      return url.includes('oauth2') ? json(200, { access_token: 'at' }) : json(200, { playerId: 'p1', displayName: 'Juma' });
    }) as unknown as typeof fetch;
    expect(await playerFromAuthCode('code', 'cid', 'secret', fetcher)).toEqual({ playerId: 'p1', name: 'Juma' });
    expect(calls).toHaveLength(2);
  });

  it('rejects bad codes', async () => {
    const fetcher = (async () => json(400, { error: 'invalid_grant' })) as unknown as typeof fetch;
    await expect(playerFromAuthCode('bad', 'cid', 'secret', fetcher)).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(playerFromAuthCode('', 'cid', 'secret', fetcher)).rejects.toMatchObject({ code: 'invalid-argument' });
  });
});
