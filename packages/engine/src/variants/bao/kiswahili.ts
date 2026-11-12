import { Dir, GameEvent, GameState, Move, MoveResult, Player, Variant } from '../../types';
import { assertLegal, cloneState, other } from '../../util';
import {
  BAO_PITS,
  baoOwner,
  captureKichwa,
  continueSowing,
  frontPits,
  isKichwa,
  kichwaDir,
  kichwaPit,
  mtajiMoves,
  nyumbaPit,
  opposite,
  pitIndex,
  pitX,
  playMtaji,
  SowEnd,
  sowRing,
} from './core';
import { finishBaoTurn } from './kujifunza';

/**
 * Bao la Kiswahili, the full game.
 *
 * Setup: each player has 22 seeds in their store, 6 in their nyumba (South (4,1),
 * North (3,2)) and 2 in each of the two pits to the nyumba's right (from that
 * player's side). Same layout as the 2017 prototype.
 *
 * Namua stage (while you have seeds in store), each turn you place one seed
 * from your store into a pit in your front row:
 * - Capture (compulsory when possible): the pit was occupied and the opposite
 *   pit has seeds. Take them and sow from a kichwa: the left one if the pit is
 *   a left kichwa/kimbi, the right one for the right side, otherwise your choice.
 *   The move then continues like a mtaji capture: capture again, relay from
 *   occupied pits, end in an empty pit. Ending in your working nyumba stops the
 *   move unless you choose safari (keep sowing from it, which ends its status).
 * - Takasa (no capture possible anywhere): place in an occupied pit, preferring
 *   pits with 2+ seeds, pick up everything and sow in either direction (a kichwa
 *   sows inward). Relay sowing continues without captures and stops in your
 *   working nyumba. You may not takasa from your working nyumba. If it is your
 *   only occupied front pit, you "tax" it: take 2 seeds and sow them.
 *
 * The nyumba "works" while you still own it and it holds 6+ seeds. You lose it
 * for good when the opponent captures from it or you empty it.
 *
 * Mtaji stage (store empty): plain mtaji moves, as in Bao la Kujifunza.
 * You lose when your front row is empty or you have no legal move.
 */
const ownsNyumba = (s: GameState, p: Player) => s.meta[`nyumba${p}`] === true;
export const nyumbaWorks = (s: GameState, p: Player) => ownsNyumba(s, p) && s.pits[nyumbaPit(p)]! >= 6;
const inNamua = (s: GameState) => s.stores[s.toMove] > 0;

function initialState(): GameState {
  const pits = Array(BAO_PITS).fill(0);
  // South: nyumba (4,1), then (5,1), (6,1) to South's right.
  pits[pitIndex(4, 1)] = 6;
  pits[pitIndex(5, 1)] = 2;
  pits[pitIndex(6, 1)] = 2;
  // North sits on the other side, so its right is our left.
  pits[pitIndex(3, 2)] = 6;
  pits[pitIndex(2, 2)] = 2;
  pits[pitIndex(1, 2)] = 2;
  return {
    variant: 'bao-kiswahili',
    pits,
    stores: [22, 22],
    toMove: 0,
    phase: 'namua',
    ply: 0,
    winner: null,
    meta: { nyumba0: true, nyumba1: true },
  };
}

const capturesFrom = (s: GameState, pit: number) => s.pits[pit]! >= 1 && s.pits[opposite(pit)]! > 0;

/** Apply a namua move (already validated). Mutates `s`, returns how sowing ended. */
function playNamua(s: GameState, m: Move, events: GameEvent[]): SowEnd {
  const me = s.toMove;
  const nyumba = nyumbaPit(me);
  const works = nyumbaWorks(s, me);
  const capture = capturesFrom(s, m.pit);
  const stopAtNyumba = (pit: number) => pit === nyumba && nyumbaWorks(s, me);

  s.stores[me]--;
  events.push({ type: 'pickStore', player: me, count: 1 });
  s.pits[m.pit]!++;
  events.push({ type: 'sow', pit: m.pit });

  if (capture) {
    const from = opposite(m.pit);
    const count = s.pits[from]!;
    s.pits[from] = 0;
    events.push({ type: 'capture', from, count, player: me });
    const k = captureKichwa(m.pit, 1, true, m.kichwa) ?? 'L';
    const dir = kichwaDir(k);
    const last = sowRing(s, me, kichwaPit(me, k), count, dir, true, events);
    return continueSowing(s, me, last, dir, true, undefined, events, {
      firstCaptureDone: true,
      stopAt: (pit) => !m.safari && stopAtNyumba(pit),
    });
  }

  const dir = m.dir!;
  let last: number;
  if (m.pit === nyumba && works) {
    // Tax: only the nyumba is occupied. Take 2 seeds, it keeps its status.
    s.pits[nyumba]! -= 2;
    events.push({ type: 'tax', pit: nyumba, count: 2 });
    last = sowRing(s, me, nyumba, 2, dir, false, events);
  } else {
    const hand = s.pits[m.pit]!;
    s.pits[m.pit] = 0;
    events.push({ type: 'pick', pit: m.pit, count: hand });
    last = sowRing(s, me, m.pit, hand, dir, false, events);
  }
  return continueSowing(s, me, last, dir, false, undefined, events, { stopAt: stopAtNyumba });
}

function namuaMoves(s: GameState): Move[] {
  const me = s.toMove;
  const front = frontPits(me);

  const captures = front.filter((p) => capturesFrom(s, p));
  if (captures.length > 0) {
    const moves: Move[] = [];
    for (const pit of captures) {
      const forced = captureKichwa(pit, 1, true) !== null;
      const options: Move[] = forced ? [{ pit }] : [{ pit, kichwa: 'L' }, { pit, kichwa: 'R' }];
      for (const m of options) {
        moves.push(m);
        // Offer safari only when the move would actually stop in the nyumba.
        if (playNamua(cloneState(s), m, []) === 'stopped') moves.push({ ...m, safari: true });
      }
    }
    return moves;
  }

  const nyumba = nyumbaPit(me);
  const works = nyumbaWorks(s, me);
  const eligible = front.filter((p) => s.pits[p]! >= 1 && !(works && p === nyumba));
  const both = (pit: number): Move[] => [
    { pit, dir: 1 as Dir },
    { pit, dir: -1 as Dir },
  ];
  if (eligible.length === 0) return works ? both(nyumba) : [];

  const multi = eligible.filter((p) => s.pits[p]! >= 2);
  const starts = multi.length > 0 ? multi : eligible;
  return starts.flatMap((pit) => (isKichwa(pit) ? [{ pit, dir: (pitX(pit) === 0 ? 1 : -1) as Dir }] : both(pit)));
}

export const baoKiswahili: Variant = {
  id: 'bao-kiswahili',
  name: 'Bao la Kiswahili',
  pitCount: BAO_PITS,
  owner: (pit: number): Player => baoOwner(pit),
  initialState,

  legalMoves(s) {
    if (s.winner !== null) return [];
    return inNamua(s) ? namuaMoves(s) : mtajiMoves(s);
  },

  applyMove(prev, move): MoveResult {
    const m = assertLegal(this.legalMoves(prev), move, prev);
    const s = cloneState(prev);
    const me = s.toMove;
    const opp = other(me);
    const events: GameEvent[] = [];

    if (inNamua(s)) playNamua(s, m, events);
    else playMtaji(s, m, events);

    // Nyumba status is lost for good when it is emptied or captured.
    for (const e of events.slice()) {
      if (e.type === 'pick' && e.pit === nyumbaPit(me) && ownsNyumba(s, me)) {
        s.meta[`nyumba${me}`] = false;
        events.push({ type: 'nyumbaLost', player: me });
      }
      if (e.type === 'capture' && e.from === nyumbaPit(opp) && ownsNyumba(s, opp)) {
        s.meta[`nyumba${opp}`] = false;
        events.push({ type: 'nyumbaLost', player: opp });
      }
    }

    const endEvent = events.length;
    finishBaoTurn(s, events, (x) => this.legalMoves(x));
    const phase = s.stores[s.toMove] > 0 ? 'namua' : 'mtaji';
    if (phase !== s.phase && s.winner === null) {
      s.phase = phase;
      events.splice(endEvent, 0, { type: 'phase', phase });
    }
    return { state: s, events };
  },
};
