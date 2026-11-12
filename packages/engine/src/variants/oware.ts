import { GameEvent, GameState, MoveResult, Player, Variant } from '../types';
import { assertLegal, cloneState, other, sum } from '../util';

/**
 * Oware, Abapa rules (12 pits, 4 seeds each, 48 total).
 *
 *   North:  11 10  9  8  7  6
 *   South:   0  1  2  3  4  5
 *
 * - Sow counter-clockwise, skipping the origin pit on laps of 12+ seeds.
 * - Last seed in an opponent pit making 2 or 3 captures it, plus the
 *   unbroken run of 2s/3s before it on the opponent's side.
 * - Grand slam (capturing every opponent seed) is allowed but captures nothing.
 * - If the opponent is empty you must feed them; if you cannot, you take
 *   the seeds left on your side and the game ends.
 * - First to 25 wins; 24-24 is a draw. After `cycleLimit` plies without a
 *   capture each player takes the seeds on their own side.
 */
export interface OwareOptions {
  cycleLimit?: number;
}

const PITS = 12;
const owner = (pit: number): Player => (pit < 6 ? 0 : 1);
const side = (p: Player) => (p === 0 ? [0, 1, 2, 3, 4, 5] : [6, 7, 8, 9, 10, 11]);
const sideSeeds = (s: GameState, p: Player) => sum(side(p).map((i) => s.pits[i]!));

/** Does sowing from `pit` reach the opponent's side? */
const feeds = (s: GameState, pit: number) => s.pits[pit]! > 5 - (pit % 6);

export const oware: Variant<OwareOptions> = {
  id: 'oware',
  name: 'Oware (Abapa)',
  pitCount: PITS,
  owner,

  initialState(opts = {}) {
    return {
      variant: 'oware',
      pits: Array(PITS).fill(4),
      stores: [0, 0],
      toMove: 0,
      phase: 'play',
      ply: 0,
      winner: null,
      meta: { sinceCapture: 0, cycleLimit: opts.cycleLimit ?? 100 },
    };
  },

  legalMoves(s) {
    if (s.winner !== null) return [];
    const mine = side(s.toMove).filter((p) => s.pits[p]! > 0);
    if (sideSeeds(s, other(s.toMove)) === 0) {
      return mine.filter((p) => feeds(s, p)).map((pit) => ({ pit }));
    }
    return mine.map((pit) => ({ pit }));
  },

  applyMove(prev, move): MoveResult {
    assertLegal(this.legalMoves(prev), move, prev);
    const s = cloneState(prev);
    const me = s.toMove;
    const opp = other(me);
    const events: GameEvent[] = [];

    let hand = s.pits[move.pit]!;
    s.pits[move.pit] = 0;
    events.push({ type: 'pick', pit: move.pit, count: hand });

    let pos = move.pit;
    while (hand > 0) {
      pos = (pos + 1) % PITS;
      if (pos === move.pit) continue;
      s.pits[pos]!++;
      hand--;
      events.push({ type: 'sow', pit: pos });
    }

    // Collect the capture run backwards from the last pit.
    const run: number[] = [];
    for (let p = pos; owner(p) === opp && (s.pits[p] === 2 || s.pits[p] === 3); p = (p + PITS - 1) % PITS) {
      run.push(p);
    }
    const runSeeds = sum(run.map((p) => s.pits[p]!));
    const grandSlam = run.length > 0 && runSeeds === sideSeeds(s, opp);
    if (run.length > 0 && !grandSlam) {
      for (const p of run) {
        events.push({ type: 'capture', from: p, count: s.pits[p]!, player: me });
        s.pits[p] = 0;
      }
      s.stores[me] += runSeeds;
      s.meta.sinceCapture = 0;
    } else {
      s.meta.sinceCapture = (s.meta.sinceCapture as number) + 1;
    }

    s.ply++;
    s.toMove = opp;

    const takeOwnSides = () => {
      for (const p of [0, 1] as Player[]) {
        for (const pit of side(p)) {
          if (s.pits[pit]! > 0) {
            events.push({ type: 'capture', from: pit, count: s.pits[pit]!, player: p });
            s.stores[p] += s.pits[pit]!;
            s.pits[pit] = 0;
          }
        }
      }
    };

    if (s.stores[0] > 24 || s.stores[1] > 24) {
      s.winner = s.stores[0] > 24 ? 0 : 1;
    } else if (s.stores[0] === 24 && s.stores[1] === 24) {
      s.winner = 'draw';
    } else if (this.legalMoves(s).length === 0 || (s.meta.sinceCapture as number) >= (s.meta.cycleLimit as number)) {
      // Next player cannot move (or cannot feed), or the game is cycling.
      takeOwnSides();
      s.winner = s.stores[0] === s.stores[1] ? 'draw' : s.stores[0] > s.stores[1] ? 0 : 1;
    }

    events.push(s.winner !== null ? { type: 'end', winner: s.winner } : { type: 'turn', player: s.toMove });
    return { state: s, events };
  },
};
