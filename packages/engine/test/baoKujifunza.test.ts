import { describe, expect, it } from 'vitest';
import { baoBoard as b, baoKujifunza, GameState } from '../src';

const empty = (): GameState => ({ ...baoKujifunza.initialState(), pits: Array(32).fill(0) });
const put = (s: GameState, x: number, y: number, n: number) => {
  s.pits[b.pitIndex(x, y)] = n;
  return s;
};

describe('bao board geometry', () => {
  it('ring mapping round-trips for both players', () => {
    for (const p of [0, 1] as const) {
      const pits = b.ownPits(p);
      expect(new Set(pits).size).toBe(16);
      pits.forEach((pit, r) => {
        expect(b.baoOwner(pit)).toBe(p);
        expect(b.pitToRing(pit)).toBe(r);
      });
    }
  });

  it('front row is continuous with the back row at both ends', () => {
    expect(b.ringToPit(0, 7)).toBe(b.pitIndex(7, 1));
    expect(b.ringToPit(0, 8)).toBe(b.pitIndex(7, 0));
    expect(b.ringToPit(0, 15)).toBe(b.pitIndex(0, 0));
    expect(b.ringToPit(0, 16)).toBe(b.pitIndex(0, 1));
    expect(b.ringToPit(1, -1)).toBe(b.pitIndex(0, 3));
  });

  it('opposite pairs the two front rows', () => {
    expect(b.opposite(b.pitIndex(3, 1))).toBe(b.pitIndex(3, 2));
    expect(b.opposite(b.pitIndex(3, 2))).toBe(b.pitIndex(3, 1));
  });

  it('nyumba matches the legacy layout', () => {
    expect(b.nyumbaPit(0)).toBe(b.pitIndex(4, 1));
    expect(b.nyumbaPit(1)).toBe(b.pitIndex(3, 2));
  });
});

describe('bao la kujifunza', () => {
  it('starts with 2 seeds everywhere; captures are compulsory', () => {
    const s = baoKujifunza.initialState();
    expect(s.pits).toEqual(Array(32).fill(2));
    const moves = baoKujifunza.legalMoves(s);
    expect(moves.length).toBeGreaterThan(0);
    // Every opening move must capture: the landing pit is always a non-empty front pit facing seeds.
    for (const m of moves) {
      const land = b.landingPit(0, m.pit, 2, m.dir!);
      expect(b.isFront(land)).toBe(true);
    }
  });

  it('sows captured seeds from the kichwa nearest a kimbi capture', () => {
    const s = empty();
    put(s, 0, 0, 2); // back-left pit, ring 15
    put(s, 1, 1, 1); // south kimbi (left)
    put(s, 1, 2, 3); // north opposite kimbi
    put(s, 5, 2, 1); // keep north alive
    put(s, 6, 2, 2);
    // dir +1 from ring 15: ring 0 (kichwa L), ring 1 (kimbi L) -> lands on kimbi holding 2, captures 3.
    const moves = baoKujifunza.legalMoves(s);
    expect(moves).toContainEqual({ pit: b.pitIndex(0, 0), dir: 1 });
    const { state, events } = baoKujifunza.applyMove(s, { pit: b.pitIndex(0, 0), dir: 1 });
    expect(events).toContainEqual({ type: 'capture', from: b.pitIndex(1, 2), count: 3, player: 0 });
    // 3 captured seeds sown from left kichwa: (0,1), (1,1), (2,1)
    // kichwa: 1 (from first sowing) + 1; kimbi: 2 + 1; (2,1): 0 + 1 -> lands in empty pit, turn ends.
    expect(state.pits[b.pitIndex(0, 1)]).toBe(2);
    expect(state.pits[b.pitIndex(1, 1)]).toBe(3);
    expect(state.pits[b.pitIndex(2, 1)]).toBe(1);
    expect(state.pits[b.pitIndex(1, 2)]).toBe(0);
    expect(state.toMove).toBe(1);
  });

  it('lets the player choose the kichwa for a middle capture', () => {
    const s = empty();
    put(s, 2, 1, 2); // -> (3,1), (4,1)
    put(s, 4, 1, 1);
    put(s, 4, 2, 2);
    put(s, 0, 2, 2);
    const moves = baoKujifunza.legalMoves(s).filter((m) => m.pit === b.pitIndex(2, 1) && m.dir === 1);
    expect(moves).toEqual([
      { pit: b.pitIndex(2, 1), dir: 1, kichwa: 'L' },
      { pit: b.pitIndex(2, 1), dir: 1, kichwa: 'R' },
    ]);
    const right = baoKujifunza.applyMove(s, moves[1]!).state;
    // 2 captured seeds from right kichwa going left: (7,1), (6,1)
    expect(right.pits[b.pitIndex(7, 1)]).toBe(1);
    expect(right.pits[b.pitIndex(6, 1)]).toBe(1);
  });

  it('relay-sows on a non-capturing (takasa) move until an empty pit', () => {
    const s = empty();
    put(s, 0, 1, 2); // -> (1,1), (2,1); (2,1) had 1 -> 2, relay 2 -> (3,1), (4,1) empty: stop
    put(s, 2, 1, 1);
    put(s, 7, 2, 1); // north has seeds only where no capture is possible
    put(s, 7, 3, 2);
    const moves = baoKujifunza.legalMoves(s);
    expect(moves.every((m) => !m.kichwa)).toBe(true);
    const { state, events } = baoKujifunza.applyMove(s, { pit: b.pitIndex(0, 1), dir: 1 });
    expect(events.filter((e) => e.type === 'capture')).toHaveLength(0);
    expect([0, 1, 2, 3, 4].map((x) => state.pits[b.pitIndex(x, 1)])).toEqual([0, 1, 0, 1, 1]);
  });

  it('takasa must start from the front row when it has a pit with 2+ seeds', () => {
    const s = empty();
    put(s, 0, 1, 2);
    put(s, 5, 0, 3);
    put(s, 7, 2, 1);
    put(s, 7, 3, 2);
    const pits = new Set(baoKujifunza.legalMoves(s).map((m) => m.pit));
    expect([...pits]).toEqual([b.pitIndex(0, 1)]);
  });

  it('wins when the opponent front row is emptied', () => {
    const s = empty();
    put(s, 2, 1, 2);
    put(s, 4, 1, 1);
    put(s, 4, 2, 5); // north's only front seeds
    put(s, 4, 3, 9);
    const { state } = baoKujifunza.applyMove(s, { pit: b.pitIndex(2, 1), dir: 1, kichwa: 'L' });
    expect(state.winner).toBe(0);
    expect(baoKujifunza.legalMoves(state)).toEqual([]);
  });
});
