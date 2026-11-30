import { GameError } from './logic';

/**
 * Play Games sign-in. Firebase's web SDK has no Play Games provider, so the app sends the
 * one-time server auth code from Play Games Services; we exchange it with Google for the
 * player's id and keep a pgsPlayers/{playerId} → uid link. A player is then the same Bao
 * account on any Android phone: a new phone gets a custom token for the linked uid.
 */

/** Document at pgsPlayers/{playerId}: server-only. */
export interface PgsLink {
  uid: string;
  linkedAt: number;
}

export type PgsDecision =
  /** Not linked yet: link this Play Games player to the caller's account. */
  | { kind: 'link' }
  /** Already linked to the caller: nothing to do. */
  | { kind: 'same' }
  /** Linked to another account: the app should switch to it (custom token for `uid`). */
  | { kind: 'switch'; uid: string };

export function pgsDecision(existing: PgsLink | null, caller: string): PgsDecision {
  if (!existing) return { kind: 'link' };
  if (existing.uid === caller) return { kind: 'same' };
  return { kind: 'switch', uid: existing.uid };
}

/** Exchanges the Play Games server auth code for the player's id (and display name). */
export async function playerFromAuthCode(
  code: unknown,
  clientId: string,
  clientSecret: string,
  fetcher: typeof fetch = fetch,
): Promise<{ playerId: string; name: string | null }> {
  if (typeof code !== 'string' || !code) throw new GameError('invalid-argument', 'code is required');
  const tokenRes = await fetcher('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, grant_type: 'authorization_code', redirect_uri: '' }).toString(),
  });
  const token = (await tokenRes.json().catch(() => ({}))) as { access_token?: string };
  if (!tokenRes.ok || !token.access_token) throw new GameError('permission-denied', 'Play Games sign-in failed');
  const meRes = await fetcher('https://games.googleapis.com/games/v1/players/me', {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });
  const me = (await meRes.json().catch(() => ({}))) as { playerId?: string; displayName?: string };
  if (!meRes.ok || !me.playerId) throw new GameError('permission-denied', 'Play Games sign-in failed');
  return { playerId: me.playerId, name: me.displayName ?? null };
}
