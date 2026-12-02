import { type Invitable, nameKey } from '@bao/engine';

/** What a search box holds: an email, a player id, or (part of) a name. */
export type PlayerQuery = { kind: 'email'; email: string } | { kind: 'id'; uid: string } | { kind: 'name'; key: string } | null;

export function parsePlayerQuery(raw: unknown): PlayerQuery {
  if (typeof raw !== 'string') return null;
  const q = raw.trim();
  if (q.length < 2 || q.length > 128) return null;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(q)) return { kind: 'email', email: q.toLowerCase() };
  // Firebase uids: 28 letters and digits (any length 20+ of that alphabet is treated as an id).
  if (/^[A-Za-z0-9]{20,128}$/.test(q)) return { kind: 'id', uid: q };
  const key = nameKey(q);
  return key.length >= 2 ? { kind: 'name', key } : null;
}

/** May `me` find and challenge a player with this setting? (Never themselves.) */
export function canReach(invitable: Invitable | undefined, isFriend: boolean, isSelf: boolean): boolean {
  if (isSelf) return false;
  const rule = invitable ?? 'everyone';
  return rule === 'everyone' || (rule === 'friends' && isFriend);
}

/** Searches allowed per player per hour (stops anyone combing through accounts). */
export const SEARCHES_PER_HOUR = 30;

/** Counts a search in the player's hourly window; throws past the limit. */
export function countSearch(state: { searchHour?: number; searchCount?: number } | undefined, now: number) {
  const hour = Math.floor(now / 3_600_000);
  const count = state?.searchHour === hour ? (state.searchCount ?? 0) : 0;
  if (count >= SEARCHES_PER_HOUR) return null;
  return { searchHour: hour, searchCount: count + 1 };
}
