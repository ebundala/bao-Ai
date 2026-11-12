import { GameEvent, MoveResult, Player, Variant } from '../types';
import { assertLegal, cloneState, other, sum } from '../util';

/**
 * Kalah (6 pits per side + a store each).
 *
 * Pit layout (counter-clockwise sowing order):
 *   North:  11 10  9  8  7  6
 *   South:   0  1  2  3  4  5
 * South's store sits after pit 5, North's after pit 11.
 */
export interface KalahOptions {
  seeds?: number;
  /** Capture own last seed even if the opposite pit is empty (some house rules). */
  emptyCapture?: boolean;
}

const PITS = 12;
const owner = (pit: number): Player => (pit < 6 ? 0 : 1);
const opposite = (pit: number) => 11 - pit;
const sideRange = (p: Player) => (p === 0 ? [0, 1, 2, 3, 4, 5] : [6, 7, 8, 9, 10, 11]);

export const kalah: Variant<KalahOptions> = {
  id: 'kalah',
  name: 'Kalah',
  pitCount: PITS,
  owner,

  initialState(opts = {}) {
    const seeds = opts.seeds ?? 4;
    return {
      variant: 'kalah',
      pits: Array(PITS).fill(seeds),
      stores: [0, 0],
      toMove: 0,
      phase: 'play',
      ply: 0,
      winner: null,
      meta: { emptyCapture: opts.emptyCapture ?? false },
    };
  },

  legalMoves(s) {
    if (s.winner !== null) return [];
    return sideRange(s.toMove)
      .filter((p) => s.pits[p]! > 0)
      .map((pit) => ({ pit }));
  },

  applyMove(prev, move): MoveResult {
    assertLegal(this.legalMoves(prev), move, prev);
    const s = cloneState(prev);
    const me = s.toMove;
    const events: GameEvent[] = [];

    let hand = s.pits[move.pit]!;
    s.pits[move.pit] = 0;
    events.push({ type: 'pick', pit: move.pit, count: hand });

    // Cursor walks 0..11 over pits, with "store" stops after pit 5 (South) and 11 (North).
    let pos = move.pit;
    let lastInStore = false;
    let atStore: Player | null = null;
    while (hand > 0) {
      if (atStore === null && (pos === 5 || pos === 11)) {
        const storeOwner = owner(pos);
        atStore = storeOwner;
        if (storeOwner === me) {
          s.stores[me]++;
          hand--;
          events.push({ type: 'sowStore', player: me });
          lastInStore = hand === 0;
          continue;
        }
        // Opponent store is skipped.
      }
      atStore = null;
      pos = (pos + 1) % PITS;
      s.pits[pos]!++;
      hand--;
      lastInStore = false;
      events.push({ type: 'sow', pit: pos });
    }

    if (!lastInStore && owner(pos) === me && s.pits[pos] === 1) {
      const opp = opposite(pos);
      const oppSeeds = s.pits[opp]!;
      if (oppSeeds > 0 || s.meta.emptyCapture) {
        const count = oppSeeds + 1;
        s.pits[opp] = 0;
        s.pits[pos] = 0;
        s.stores[me] += count;
        events.push({ type: 'capture', from: opp, count: oppSeeds, player: me });
        events.push({ type: 'capture', from: pos, count: 1, player: me });
      }
    }

    s.ply++;
    if (!lastInStore) s.toMove = other(me);

    // Game ends when either side is empty; the other side's seeds go to their owner.
    const southEmpty = sum(sideRange(0).map((p) => s.pits[p]!)) === 0;
    const northEmpty = sum(sideRange(1).map((p) => s.pits[p]!)) === 0;
    if (southEmpty || northEmpty) {
      for (const p of [0, 1] as Player[]) {
        for (const pit of sideRange(p)) {
          if (s.pits[pit]! > 0) {
            events.push({ type: 'capture', from: pit, count: s.pits[pit]!, player: p });
            s.stores[p] += s.pits[pit]!;
            s.pits[pit] = 0;
          }
        }
      }
      s.winner = s.stores[0] === s.stores[1] ? 'draw' : s.stores[0] > s.stores[1] ? 0 : 1;
      events.push({ type: 'end', winner: s.winner });
    } else {
      events.push({ type: 'turn', player: s.toMove });
    }
    return { state: s, events };
  },
};

