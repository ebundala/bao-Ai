import { GameEvent, GameState, MoveResult, Player, Variant } from '../../types';
import { assertLegal, cloneState, other } from '../../util';
import { BAO_PITS, baoOwner, frontSeeds, mtajiMoves, playMtaji } from './core';

/**
 * Bao la Kujifunza ("learner's Bao"): 2 seeds in each of the 32 pits, no
 * stock, no nyumba. Every move is a mtaji move:
 * - captures are compulsory; a capture move must start from a pit with 2-15 seeds;
 * - captured seeds are sown from a kichwa and the move continues (capture again or relay);
 * - otherwise the move is takasa: relay-sow until the last seed lands in an empty pit,
 *   starting from the front row if any front pit holds 2+ seeds.
 * A player loses when their front row is empty or they have no legal move.
 */
export function finishBaoTurn(s: GameState, events: GameEvent[], legal: (s: GameState) => unknown[]): void {
  const me = s.toMove;
  const opp = other(me);
  s.ply++;
  s.toMove = opp;
  if (frontSeeds(s, opp) === 0 || legal(s).length === 0) {
    s.winner = me;
    events.push({ type: 'end', winner: me });
  } else {
    events.push({ type: 'turn', player: opp });
  }
}

export const baoKujifunza: Variant = {
  id: 'bao-kujifunza',
  name: 'Bao la Kujifunza',
  pitCount: BAO_PITS,
  owner: (pit: number): Player => baoOwner(pit),

  initialState() {
    return {
      variant: 'bao-kujifunza',
      pits: Array(BAO_PITS).fill(2),
      stores: [0, 0],
      toMove: 0,
      phase: 'mtaji',
      ply: 0,
      winner: null,
      meta: {},
    };
  },

  legalMoves(s) {
    if (s.winner !== null) return [];
    return mtajiMoves(s);
  },

  applyMove(prev, move): MoveResult {
    const m = assertLegal(this.legalMoves(prev), move, prev);
    const s = cloneState(prev);
    const events: GameEvent[] = [];
    playMtaji(s, m, events);
    finishBaoTurn(s, events, (x) => this.legalMoves(x));
    return { state: s, events };
  },
};
