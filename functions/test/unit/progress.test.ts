import { describe, expect, it } from 'vitest';
import { GameError, newGame, resign } from '../../src/logic';
import { ONLINE_STAKE, PRO_LIFETIME, STARTER_COINS } from '@bao/engine';
import {
  applyCoins,
  buyTheme,
  claimAdReward,
  coinsForEvent,
  claimDaily,
  defaultProfile,
  defaultWallet,
  eloDelta,
  equipTheme,
  settleGame,
  proUntilFromSubscriber,
  settleExpiredPro,
  takeStake,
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
    const g = { ...resign(newGame('oware', 'a', 'b', T0, () => 0.1), 'a', T0), stake: ONLINE_STAKE }; // b (North) wins
    const up = settleGame(g, [defaultProfile('a', T0), defaultProfile('b', T0)]);
    expect(up.ratingDelta).toEqual([-16, 16]);
    expect(up.profiles[0].ratings.oware).toBe(1184);
    expect(up.profiles[1].ratings.oware).toBe(1216);
    expect(up.profiles[1].stats.oware).toEqual({ played: 1, won: 1, drawn: 0 });
    expect(up.profiles[0].stats.oware).toEqual({ played: 1, won: 0, drawn: 0 });
    // Winner takes all: both stakes.
    expect(up.coins).toEqual([0, 2 * ONLINE_STAKE]);
  });

  it('treats a draw as half a point', () => {
    const g = { ...resign(newGame('kalah', 'a', 'b', T0, () => 0.1), 'a', T0), winner: 'draw' as const, stake: ONLINE_STAKE };
    const up = settleGame(g, [defaultProfile('a', T0), defaultProfile('b', T0)]);
    expect(up.ratingDelta).toEqual([0, 0]);
    // A draw hands each stake back.
    expect(up.coins).toEqual([ONLINE_STAKE, ONLINE_STAKE]);
    expect(up.profiles[0].stats.kalah?.drawn).toBe(1);
  });

  it('pays nothing for games from before stakes', () => {
    const g = resign(newGame('kalah', 'a', 'b', T0, () => 0.1), 'a', T0);
    expect(settleGame(g, [defaultProfile('a', T0), defaultProfile('b', T0)]).coins).toEqual([0, 0]);
  });
});

describe('online stake', () => {
  it('starts players with enough for a few games and takes the stake only if they have it', () => {
    expect(defaultWallet().coins).toBe(STARTER_COINS);
    expect(takeStake({ ...defaultWallet(), coins: 7 }, ONLINE_STAKE, true).coins).toBe(2);
    expect(code(() => takeStake({ ...defaultWallet(), coins: ONLINE_STAKE - 1 }, ONLINE_STAKE, true))).toBe('failed-precondition');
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
    const w = claimDaily({ ...defaultWallet(), coins: 0 }, T0);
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

describe('ad rewards', () => {
  it('pays 25 coins up to 5 times per UTC day', () => {
    let w = { ...defaultWallet(), coins: 0 };
    for (let i = 0; i < 5; i++) w = claimAdReward(w, T0 + i);
    expect(w.coins).toBe(125);
    expect(code(() => claimAdReward(w, T0 + 10))).toBe('failed-precondition');
    expect(claimAdReward(w, T0 + 86_400_000).coins).toBe(150);
  });
});

describe('store events', () => {
  const ev = (type: string, product_id?: string) => ({ id: 'e1', type, app_user_id: 'u', product_id });
  it('grants coin packs on purchase and takes them back on refund', () => {
    expect(coinsForEvent(ev('NON_RENEWING_PURCHASE', 'coins_500'))).toBe(500);
    expect(coinsForEvent(ev('INITIAL_PURCHASE', 'coins_1500'))).toBe(1500);
    expect(coinsForEvent(ev('CANCELLATION', 'coins_500'))).toBe(-500);
  });
  it('ignores other products and event types', () => {
    expect(coinsForEvent(ev('NON_RENEWING_PURCHASE', 'remove_ads'))).toBe(0);
    expect(coinsForEvent(ev('RENEWAL', 'coins_500'))).toBe(0);
    expect(coinsForEvent(ev('TEST'))).toBe(0);
  });
  it('never takes a wallet below zero', () => {
    expect(applyCoins({ ...defaultWallet(), coins: 100 }, -500).coins).toBe(0);
  });
});

describe('bao pro', () => {
  const sub = (entitlements: object) => ({ subscriber: { entitlements } });

  it('reads lifetime, subscription and missing entitlements from RevenueCat', () => {
    expect(proUntilFromSubscriber(sub({ bao_pro: { expires_date: null } }))).toBe(PRO_LIFETIME);
    expect(proUntilFromSubscriber(sub({ bao_pro: { expires_date: '2027-01-01T00:00:00Z' } }))).toBe(
      Date.parse('2027-01-01T00:00:00Z'),
    );
    expect(proUntilFromSubscriber(sub({ other: { expires_date: null } }))).toBeNull();
    expect(proUntilFromSubscriber({})).toBeNull();
    expect(proUntilFromSubscriber(null)).toBeNull();
  });

  it('unlocks every board while active, and falls back to classic after it lapses', () => {
    const pro = { ...defaultWallet(), proUntil: T0 + 1000 };
    const w = equipTheme(pro, 'gold', T0);
    expect(w.equipped).toBe('gold');
    expect(code(() => equipTheme({ ...pro, proUntil: T0 - 1 }, 'gold', T0))).toBe('failed-precondition');
    expect(settleExpiredPro(w, T0 + 2000).equipped).toBe('classic');
    expect(settleExpiredPro(w, T0).equipped).toBe('gold');
    // Boards bought with coins stay usable without Pro.
    const bought = { ...w, owned: [...w.owned, 'gold' as const], proUntil: null };
    expect(settleExpiredPro(bought, T0).equipped).toBe('gold');
  });
});
