import { describe, expect, it } from 'vitest';
import { canReach, countSearch, parsePlayerQuery, SEARCHES_PER_HOUR } from '../../src/players';

describe('finding players', () => {
  it('reads an email, a player id, or the start of a name', () => {
    expect(parsePlayerQuery(' Amina@Example.com ')).toEqual({ kind: 'email', email: 'amina@example.com' });
    expect(parsePlayerQuery('kQcssthw16aUROSyswYBbjV3j4o2')).toEqual({ kind: 'id', uid: 'kQcssthw16aUROSyswYBbjV3j4o2' });
    expect(parsePlayerQuery('  Mama   Bao ')).toEqual({ kind: 'name', key: 'mama bao' });
    expect(parsePlayerQuery('a')).toBeNull();
    expect(parsePlayerQuery(42)).toBeNull();
  });

  it('lets a player be found and challenged by everyone, friends only, or no one', () => {
    expect(canReach(undefined, false, false)).toBe(true); // everyone by default
    expect(canReach('everyone', false, false)).toBe(true);
    expect([canReach('friends', true, false), canReach('friends', false, false)]).toEqual([true, false]);
    expect([canReach('none', true, false), canReach('none', false, false)]).toEqual([false, false]);
    expect(canReach('everyone', false, true)).toBe(false); // never yourself
  });

  it('allows a limited number of searches an hour', () => {
    const t = Date.UTC(2026, 11, 2, 10, 15);
    let state: { searchHour?: number; searchCount?: number } | undefined;
    for (let i = 0; i < SEARCHES_PER_HOUR; i++) state = countSearch(state, t)!;
    expect(countSearch(state, t)).toBeNull();
    expect(countSearch(state, t + 3_600_000)).toMatchObject({ searchCount: 1 }); // the next hour
  });
});
