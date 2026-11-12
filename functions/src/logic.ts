import {
  EndReason,
  getVariant,
  IllegalMoveError,
  Move,
  OnlineGame,
  other,
  Player,
  QueueTicket,
  VariantId,
  variants,
} from '@bao/engine';

export type { EndReason, OnlineGame, QueueTicket };

/** Time each player has per move. Running out loses the game. */
export const TURN_MS = 60_000;
/** A queue ticket older than this is treated as abandoned. */
export const TICKET_TTL_MS = 2 * 60_000;

export type GameErrorCode = 'not-found' | 'permission-denied' | 'failed-precondition' | 'invalid-argument' | 'aborted';

export class GameError extends Error {
  constructor(
    public code: GameErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'GameError';
  }
}

export const isVariant = (v: unknown): v is VariantId => typeof v === 'string' && v in variants;

export function newGame(variant: VariantId, a: string, b: string, now: number, random = Math.random): OnlineGame {
  if (a === b) throw new GameError('invalid-argument', 'A game needs two different players');
  const players: [string, string] = random() < 0.5 ? [a, b] : [b, a];
  return {
    variant,
    players,
    state: getVariant(variant).initialState(),
    seq: 0,
    status: 'active',
    winner: null,
    endReason: null,
    lastMove: null,
    lastEvents: [],
    turnDeadline: now + TURN_MS,
    createdAt: now,
    updatedAt: now,
  };
}

export function seatOf(game: OnlineGame, uid: string): Player {
  const seat = game.players.indexOf(uid);
  if (seat < 0) throw new GameError('permission-denied', 'You are not playing in this game');
  return seat as Player;
}

const assertActive = (game: OnlineGame) => {
  if (game.status !== 'active') throw new GameError('failed-precondition', 'Game is over');
};

/** Strip unknown fields so clients can't smuggle data into the game document. */
export function sanitizeMove(raw: unknown): Move {
  if (typeof raw !== 'object' || raw === null) throw new GameError('invalid-argument', 'Move must be an object');
  const r = raw as Record<string, unknown>;
  if (!Number.isInteger(r.pit)) throw new GameError('invalid-argument', 'Move needs an integer pit');
  const move: Move = { pit: r.pit as number };
  if (r.dir === 1 || r.dir === -1) move.dir = r.dir;
  if (r.kichwa === 'L' || r.kichwa === 'R') move.kichwa = r.kichwa;
  if (r.safari === true) move.safari = true;
  return move;
}

export function applySubmittedMove(
  game: OnlineGame,
  uid: string,
  rawMove: unknown,
  expectedSeq: unknown,
  now: number,
): OnlineGame {
  assertActive(game);
  const seat = seatOf(game, uid);
  if (expectedSeq !== game.seq) throw new GameError('aborted', 'The game moved on; refresh and try again');
  if (game.state.toMove !== seat) throw new GameError('failed-precondition', 'It is not your turn');
  if (now > game.turnDeadline) throw new GameError('failed-precondition', 'Your time for this move ran out');

  const move = sanitizeMove(rawMove);
  let result;
  try {
    result = getVariant(game.variant).applyMove(game.state, move);
  } catch (e) {
    if (e instanceof IllegalMoveError) throw new GameError('invalid-argument', e.message);
    throw e;
  }
  const finished = result.state.winner !== null;
  return {
    ...game,
    state: result.state,
    seq: game.seq + 1,
    status: finished ? 'finished' : 'active',
    winner: result.state.winner,
    endReason: finished ? 'normal' : null,
    lastMove: move,
    lastEvents: result.events,
    turnDeadline: now + TURN_MS,
    updatedAt: now,
  };
}

const finish = (game: OnlineGame, winner: Player, reason: EndReason, now: number): OnlineGame => ({
  ...game,
  status: 'finished',
  winner,
  endReason: reason,
  state: { ...game.state, winner },
  lastEvents: [{ type: 'end', winner }],
  seq: game.seq + 1,
  updatedAt: now,
});

export function resign(game: OnlineGame, uid: string, now: number): OnlineGame {
  assertActive(game);
  return finish(game, other(seatOf(game, uid)), 'resign', now);
}

/** Anyone in the game (or the sweeper) can end it once the mover's clock has run out. */
export function claimTimeout(game: OnlineGame, now: number): OnlineGame {
  assertActive(game);
  if (now <= game.turnDeadline) throw new GameError('failed-precondition', 'The player to move still has time');
  return finish(game, other(game.state.toMove), 'timeout', now);
}

export type QueueOutcome =
  | { kind: 'wait'; ticket: QueueTicket }
  | { kind: 'match'; opponent: string };

/** Pair with the waiting player, or become the waiting player. */
export function pairOrWait(waiting: QueueTicket | null, uid: string, now: number): QueueOutcome {
  const fresh = waiting && now - waiting.since <= TICKET_TTL_MS;
  if (waiting && fresh && waiting.uid !== uid) return { kind: 'match', opponent: waiting.uid };
  return { kind: 'wait', ticket: { uid, since: now } };
}
