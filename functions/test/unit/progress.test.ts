import { describe, expect, it } from 'vitest';
import { GameError, newGame, resign } from '../../src/logic';
import { BoardDef, coinsForProduct, DEFAULT_BOARDS, leaguePool, minStake, parseBoards, PRO_LIFETIME, rakeOf, DEFAULT_SETTINGS, winnings } from '@bao/engine';
import {
  applyCoins,
  buyTheme,
  adRewardsLeft,
  claimAdReward,
  coinsForEvent,
  claimDaily,
  defaultProfile,
  defaultWallet,
  eloDelta,
  equipTheme,
  settleGame,
  proUntilFromEntitlements,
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
    const g = { ...resign(newGame('oware', 'a', 'b', T0, () => 0.1), 'a', T0), stake: 50 }; // b (North) wins
    const up = settleGame(g, [defaultProfile('a', T0), defaultProfile('b', T0)]);
    expect(up.ratingDelta).toEqual([-16, 16]);
    expect(up.profiles[0].ratings.oware).toBe(1184);
    expect(up.profiles[1].ratings.oware).toBe(1216);
    expect(up.profiles[1].stats.oware).toEqual({ played: 1, won: 1, drawn: 0 });
    expect(up.profiles[0].stats.oware).toEqual({ played: 1, won: 0, drawn: 0 });
    // Winner takes both stakes less the 10% house cut: 100 - 10.
    expect(up.coins).toEqual([0, 90]);
  });

  it('treats a draw as half a point', () => {
    const g = { ...resign(newGame('kalah', 'a', 'b', T0, () => 0.1), 'a', T0), winner: 'draw' as const, stake: 50 };
    const up = settleGame(g, [defaultProfile('a', T0), defaultProfile('b', T0)]);
    expect(up.ratingDelta).toEqual([0, 0]);
    // A draw hands each stake back in full (no cut).
    expect(up.coins).toEqual([50, 50]);
    expect(up.profiles[0].stats.kalah?.drawn).toBe(1);
  });

  it('pays nothing for games from before stakes', () => {
    const g = resign(newGame('kalah', 'a', 'b', T0, () => 0.1), 'a', T0);
    expect(settleGame(g, [defaultProfile('a', T0), defaultProfile('b', T0)]).coins).toEqual([0, 0]);
  });
});

describe('online stake', () => {
  it('starts players with ten games at the lowest table and takes the stake only if they have it', () => {
    expect(defaultWallet().coins).toBe(DEFAULT_SETTINGS.starterCoins);
    expect(DEFAULT_SETTINGS.starterCoins / minStake()).toBe(10);
    expect(takeStake({ ...defaultWallet(), coins: 17 }, minStake(), true).coins).toBe(7);
    expect(code(() => takeStake({ ...defaultWallet(), coins: minStake() - 1 }, minStake(), true))).toBe('failed-precondition');
  });

  it('takes a 10% house cut, rounded up, from every pot and league pool', () => {
    expect([10, 50, 200, 1000].map((stake) => winnings(stake))).toEqual([18, 90, 360, 1800]);
    expect(rakeOf(1)).toBe(1); // every paid game removes at least a coin
    expect(leaguePool({ fee: 50, players: ['a', 'b', 'c'] })).toBe(135);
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
  it('pays the daily bonus once per UTC day, more for each day of the streak', () => {
    const day = 86_400_000;
    let w = claimDaily({ ...defaultWallet(), coins: 0 }, T0);
    expect([w.coins, w.streak]).toEqual([20, 1]);
    expect(code(() => claimDaily(w, T0 + 3_600_000))).toBe('failed-precondition');
    const paid: number[] = [];
    for (let d = 1; d < 9; d++) {
      const before = w.coins;
      w = claimDaily(w, T0 + d * day);
      paid.push(w.coins - before);
    }
    // Days 2–9: the streak grows to 100 a day and stays there.
    expect(paid).toEqual([30, 40, 50, 60, 80, 100, 100, 100]);
    expect(w.streak).toBe(9);
    // Missing a day starts over.
    const back = claimDaily(w, T0 + 11 * day);
    expect([back.coins - w.coins, back.streak]).toEqual([20, 1]);
  });

  it('doubles the daily bonus with Bao Pro', () => {
    const w = claimDaily({ ...defaultWallet(), coins: 0, proUntil: T0 + 1000 }, T0);
    expect(w.coins).toBe(40);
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

describe('shop catalog', () => {
  const colors = DEFAULT_BOARDS[1]!.colors;
  const catalog: BoardDef[] = [
    ...DEFAULT_BOARDS.map((b) => (b.id === 'ebony' ? { ...b, onSale: false } : b)),
    { id: 'kilimanjaro', name: 'Kilimanjaro', price: 750, colors },
  ];

  it('sells boards added to the catalog, at the catalog price', () => {
    const w = buyTheme({ ...defaultWallet(), coins: 800 }, 'kilimanjaro', catalog);
    expect(w.coins).toBe(50);
    expect(w.equipped).toBe('kilimanjaro');
    expect(code(() => buyTheme({ ...defaultWallet(), coins: 800 }, 'kilimanjaro'))).toBe('invalid-argument');
    const repriced = catalog.map((b) => (b.id === 'savanna' ? { ...b, price: 100 } : b));
    expect(buyTheme({ ...defaultWallet(), coins: 100 }, 'savanna', repriced).coins).toBe(0);
  });

  it('stops selling a board taken off sale, but owners keep using it', () => {
    expect(code(() => buyTheme({ ...defaultWallet(), coins: 5000 }, 'ebony', catalog))).toBe('failed-precondition');
    const owner = { ...defaultWallet(), owned: ['classic', 'ebony'] };
    expect(equipTheme(owner, 'ebony', T0, catalog).equipped).toBe('ebony');
  });

  it('won’t equip a board removed from the catalog (it has no colours any more)', () => {
    const owner = { ...defaultWallet(), owned: ['classic', 'ocean'] };
    const without = catalog.filter((b) => b.id !== 'ocean');
    expect(code(() => equipTheme(owner, 'ocean', T0, without))).toBe('invalid-argument');
    expect(equipTheme(owner, 'classic', T0, without).equipped).toBe('classic');
  });

  it('reads the config document, skipping bad boards and keeping Classic free', () => {
    const boards = parseBoards({
      boards: [
        { id: 'classic', name: 'Classic', price: 99, colors },
        { id: 'kilimanjaro', name: 'Kilimanjaro', price: 750, colors, onSale: false },
        { id: 'kilimanjaro', name: 'Again', price: 1, colors },
        { id: 'Bad Id', name: 'x', price: 1, colors },
        { id: 'noprice', name: 'x', colors },
        { id: 'badcolor', name: 'x', price: 1, colors: { ...colors, wood: 'brown' } },
        { id: 'neg', name: 'x', price: -5, colors },
      ],
    });
    expect(boards.map((b) => b.id)).toEqual(['classic', 'kilimanjaro']);
    expect(boards[0]!.price).toBe(0);
    expect(boards[1]!.onSale).toBe(false);
  });

  it('reads board textures, dropping only a bad texture (not its board)', () => {
    const url = 'https://bao-mancala.web.app/boards/teak.webp';
    const [, tiled, cover, bad, http] = parseBoards({
      boards: [
        { id: 'tiled', name: 'T', price: 1, colors, texture: { url, mode: 'tile', opacity: 0.6 } },
        { id: 'cover', name: 'C', price: 1, colors, texture: { url, mode: 'stretch', opacity: 3 } },
        { id: 'bad', name: 'B', price: 1, colors, texture: { url: 'javascript:alert(1)' } },
        { id: 'http', name: 'H', price: 1, colors, texture: { url: 'http://example.com/a.png' } },
      ],
    });
    expect(tiled!.texture).toEqual({ url, mode: 'tile', opacity: 0.6 });
    expect(cover!.texture).toEqual({ url });
    expect(bad!.texture).toBeUndefined();
    expect(http!.texture).toBeUndefined();
  });

  it('reads a separate pit texture', () => {
    const url = 'https://bao-mancala.web.app/boards/stone.webp';
    const [, board] = parseBoards({ boards: [{ id: 'stone', name: 'S', price: 1, colors, pitTexture: { url, opacity: 0.5 } }] });
    expect(board!.pitTexture).toEqual({ url, opacity: 0.5 });
    expect(board!.texture).toBeUndefined();
  });

  it('falls back to the built-in boards without a usable document, and always has Classic', () => {
    expect(parseBoards(null)).toEqual(DEFAULT_BOARDS);
    expect(parseBoards({ boards: 'nope' })).toEqual(DEFAULT_BOARDS);
    expect(parseBoards({ boards: [{ id: 'x' }] })).toEqual(DEFAULT_BOARDS);
    expect(parseBoards({ boards: [{ id: 'kilimanjaro', name: 'K', price: 1, colors }] }).map((b) => b.id)).toEqual(['classic', 'kilimanjaro']);
  });
});

describe('ad rewards', () => {
  it('pays 20 coins up to 3 times per UTC day', () => {
    let w = { ...defaultWallet(), coins: 100 };
    for (let i = 0; i < 3; i++) w = claimAdReward(w, T0 + i);
    expect(w.coins).toBe(160);
    expect(adRewardsLeft(w, T0)).toEqual({ ads: 0, refills: 3 });
    expect(code(() => claimAdReward(w, T0 + 10))).toBe('failed-precondition');
    expect(claimAdReward(w, T0 + 86_400_000).coins).toBe(180);
  });

  it('gives a bigger refill instead when the player can’t afford the lowest table', () => {
    let w = { ...defaultWallet(), coins: minStake() - 1 };
    w = claimAdReward(w, T0);
    expect(w.coins).toBe(minStake() - 1 + 50);
    expect(adRewardsLeft(w, T0)).toEqual({ ads: 3, refills: 2 });
    // Refills run out after 3 a day; then a broke player gets regular rewards.
    let broke = { ...defaultWallet(), coins: 0 };
    for (let i = 0; i < 3; i++) broke = { ...claimAdReward(broke, T0 + i), coins: 0 };
    expect(claimAdReward(broke, T0 + 5).coins).toBe(20);
  });
});

describe('store events', () => {
  const ev = (type: string, product_id?: string) => ({ id: 'e1', type, app_user_id: 'u', product_id });
  it('grants coin packs on purchase and takes them back on refund', () => {
    expect(coinsForEvent(ev('NON_RENEWING_PURCHASE', 'coins_500'))).toBe(500);
    expect(coinsForEvent(ev('INITIAL_PURCHASE', 'coins_1500'))).toBe(1500);
    expect(coinsForEvent(ev('CANCELLATION', 'coins_500'))).toBe(-500);
  });
  it('reads any coin bag’s size from its product id, so new bags need no update', () => {
    expect(coinsForProduct('coins_2500')).toBe(2500);
    expect(coinsForEvent(ev('NON_RENEWING_PURCHASE', 'coins_10000'))).toBe(10000);
    expect(coinsForProduct('coins_')).toBe(0);
    expect(coinsForProduct('coins_12x')).toBe(0);
    expect(coinsForProduct('bao_pro_monthly')).toBe(0);
    expect(coinsForProduct(undefined)).toBe(0);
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
  const PRO = 'entl_pro';
  const list = (...items: object[]) => ({ object: 'list', items, next_page: null });

  it('reads lifetime, subscription and missing entitlements from RevenueCat', () => {
    expect(proUntilFromEntitlements(list({ entitlement_id: PRO, expires_at: null }), PRO)).toBe(PRO_LIFETIME);
    expect(proUntilFromEntitlements(list({ entitlement_id: PRO, expires_at: 1798761600000 }), PRO)).toBe(1798761600000);
    expect(proUntilFromEntitlements(list({ entitlement_id: 'entl_other', expires_at: null }), PRO)).toBeNull();
    expect(proUntilFromEntitlements(list(), PRO)).toBeNull();
    expect(proUntilFromEntitlements({}, PRO)).toBeNull();
    expect(proUntilFromEntitlements(null, PRO)).toBeNull();
  });

  it('gives the Pro board while active (not coin boards), and falls back to classic after it lapses', () => {
    const pro = { ...defaultWallet(), proUntil: T0 + 1000 };
    const w = equipTheme(pro, 'baobab', T0);
    expect(w.equipped).toBe('baobab');
    // Coin boards are bought with coins, Pro or not; the Pro board can't be bought.
    expect(code(() => equipTheme(pro, 'gold', T0))).toBe('failed-precondition');
    expect(code(() => buyTheme({ ...pro, coins: 5000 }, 'baobab'))).toBe('failed-precondition');
    expect(code(() => equipTheme({ ...pro, proUntil: T0 - 1 }, 'baobab', T0))).toBe('failed-precondition');
    expect(settleExpiredPro(w, T0 + 2000).equipped).toBe('classic');
    expect(settleExpiredPro(w, T0).equipped).toBe('baobab');
    // Boards bought with coins stay usable without Pro.
    const bought = { ...buyTheme({ ...w, coins: 1000 }, 'gold'), proUntil: null };
    expect(settleExpiredPro(bought, T0).equipped).toBe('gold');
  });
});
