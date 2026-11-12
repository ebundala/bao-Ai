/** 0 = South (first player / bottom of screen), 1 = North. */
export type Player = 0 | 1;

export type VariantId = 'kalah' | 'oware' | 'bao-kujifunza' | 'bao-kiswahili';

export type Winner = Player | 'draw' | null;

/**
 * Serializable game state shared by client, server and AI.
 * Never mutated: every engine function returns a fresh copy.
 */
export interface GameState {
  variant: VariantId;
  /** Pit contents. Layout is variant specific (see each variant's docs). */
  pits: number[];
  /** Seeds held off-board per player: Kalah/Oware captures, Bao namua stock. */
  stores: [number, number];
  toMove: Player;
  /** e.g. 'play' for Kalah/Oware, 'namua' | 'mtaji' for Bao. */
  phase: string;
  /** Number of moves applied so far. */
  ply: number;
  winner: Winner;
  /** Variant specific bookkeeping (must stay JSON serializable). */
  meta: Record<string, number | boolean | string | null>;
}

/** Ring direction for Bao (+1 = clockwise through own pits, -1 = anticlockwise). */
export type Dir = 1 | -1;

export interface Move {
  /** Pit index the move starts from (Bao namua: the pit the stock seed is placed in). */
  pit: number;
  /** Sowing direction (Bao only). */
  dir?: Dir;
  /** Bao: which kichwa to sow captured seeds from when the choice is free. */
  kichwa?: 'L' | 'R';
  /**
   * Bao la Kiswahili namua: if a capturing move's sowing ends in your own
   * working nyumba, true = keep sowing from it (safari, which ends the
   * nyumba's special status), false/absent = stop there.
   */
  safari?: boolean;
}

/** Fine-grained events, in order, so the UI can animate exactly what happened. */
export type GameEvent =
  | { type: 'pick'; pit: number; count: number }
  | { type: 'pickStore'; player: Player; count: number }
  | { type: 'sow'; pit: number }
  | { type: 'sowStore'; player: Player }
  | { type: 'capture'; from: number; count: number; player: Player }
  | { type: 'tax'; pit: number; count: number }
  | { type: 'nyumbaLost'; player: Player }
  | { type: 'phase'; phase: string }
  | { type: 'turn'; player: Player }
  | { type: 'end'; winner: Winner };

export interface MoveResult {
  state: GameState;
  events: GameEvent[];
}

export interface Variant<Opts = unknown> {
  id: VariantId;
  name: string;
  /** Number of pits in `GameState.pits`. */
  pitCount: number;
  initialState(opts?: Opts): GameState;
  legalMoves(state: GameState): Move[];
  /** Throws IllegalMoveError if `move` is not legal. */
  applyMove(state: GameState, move: Move): MoveResult;
  /** Which player owns a pit (for UI and AI). */
  owner(pit: number): Player;
}

export class IllegalMoveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IllegalMoveError';
  }
}
