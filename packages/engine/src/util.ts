import { GameState, IllegalMoveError, Move, Player } from './types';

export const other = (p: Player): Player => (p === 0 ? 1 : 0);

export function cloneState(s: GameState): GameState {
  return {
    ...s,
    pits: s.pits.slice(),
    stores: [s.stores[0], s.stores[1]],
    meta: { ...s.meta },
  };
}

export function sameMove(a: Move, b: Move): boolean {
  return (
    a.pit === b.pit &&
    (a.dir ?? null) === (b.dir ?? null) &&
    (a.kichwa ?? null) === (b.kichwa ?? null) &&
    (a.safari ?? false) === (b.safari ?? false)
  );
}

/** Returns the canonical legal move matching `move`, or throws. */
export function assertLegal(legal: Move[], move: Move, state: GameState): Move {
  if (state.winner !== null) throw new IllegalMoveError('Game is over');
  const found = legal.find((m) => sameMove(m, move));
  if (!found) throw new IllegalMoveError(`Illegal move ${JSON.stringify(move)}`);
  return found;
}

export const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
