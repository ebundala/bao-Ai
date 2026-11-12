import { describe, expect, it } from 'vitest';
import { GameError, newGame, resign } from '../../src/logic';
import {
  buyTheme,
  claimDaily,
  defaultProfile,
  defaultWallet,
  eloDelta,
  equipTheme,
  settleGame,
  validateName,
} from '../../src/progress';

const T0 = Date.UTC(2026, 10, 12, 10);
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof GameError) return e.code;
    throw e;
  }
  return 'ok';
};

describe('elo', () => {
  it('moves equal players by half of K and favours upsets', () => {
    expect(eloDelta(1200, 1200, 1)).toBe(16);
    expect(eloDelta(1200, 1200, 0)).toBe(-16);
    expect(eloDelta(1200, 1200, 0.5)).toBe(0);
    expect(eloDelta(1000, 1400, 1)).toBeGreaterThan(eloDelta(1400, 1000, 1));
  });
});

describe('settleGame', () => {
  it('updates ratings (zero-sum), stats and coins for both players', () => {
    const g = resign(newGame('oware', 'a', 'b', T0, () => 0.1), 'a', T0); // b (North) wins
    const up = settleGame(g, [defaultProfile('a', T0), defaultProfile('b', T0)]);
    expect(up.ratingDelta).toEqual([-16, 16]);
    expect(up.profiles[0].ratings.oware).toBe(1184);
    expect(up.profiles[1].ratings.oware).toBe(1216);
    expect(up.profiles[1].stats.oware).toEqual({ played: 1, won: 1, drawn: 0 });
    expect(up.profiles[0].stats.oware).toEqual({ played: 1, won: 0, drawn: 0 });
    expect(up.coins).toEqual([5, 20]);
  });

  it('treats a draw as half a point', () => {
    const g = { ...resign(newGame('kalah', 'a', 'b', T0, () => 0.1), 'a', T0), winner: 'draw' as const };
    const up = settleGame(g, [defaultProfile('a', T0), defaultProfile('b', T0)]);
    expect(up.ratingDelta).toEqual([0, 0]);
    expect(up.coins).toEqual([10, 10]);
    expect(up.profiles[0].stats.kalah?.drawn).toBe(1);
  });
});

describe('names', () => {
  it('accepts tidy names in any script and rejects junk', () => {
    expect(validateName('  Juma   Bakari ')).toBe('Juma Bakari');
    expect(validateName('Ñandú_7')).toBe('Ñandú_7');
    expect(code(() => validateName('a'))).toBe('invalid-argument');
    expect(code(() => validateName('x'.repeat(21)))).toBe('invalid-argument');
    expect(code(() => validateName('<script>'))).toBe('invalid-argument');
  });

  it('gives new players a readable default', () => {
    expect(defaultProfile('aB3-xyz', T0).name).toBe('Player AB3X');
  });
});

describe('wallet', () => {
  it('pays the daily bonus once per UTC day', () => {
    const w = claimDaily(defaultWallet(), T0);
    expect(w.coins).toBe(50);
    expect(code(() => claimDaily(w, T0 + 3_600_000))).toBe('failed-precondition');
    expect(claimDaily(w, T0 + 86_400_000).coins).toBe(100);
  });

  it('sells each board once, equips it, and needs enough coins', () => {
    const rich = { ...defaultWallet(), coins: 600 };
    const w = buyTheme(rich, 'ebony');
    expect(w.coins).toBe(100);
    expect(w.owned).toContain('ebony');
    expect(w.equipped).toBe('ebony');
    expect(code(() => buyTheme(w, 'ebony'))).toBe('failed-precondition');
    expect(code(() => buyTheme(w, 'gold'))).toBe('failed-precondition');
    expect(code(() => buyTheme(w, 'plaid'))).toBe('invalid-argument');
    expect(equipTheme(w, 'classic').equipped).toBe('classic');
    expect(code(() => equipTheme(w, 'gold'))).toBe('failed-precondition');
  });
});
