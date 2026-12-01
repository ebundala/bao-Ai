import {
  DEFAULT_SETTINGS,
  EndReason,
  GameSettings,
  getVariant,
  Invite,
  IllegalMoveError,
  Move,
  OnlineGame,
  other,
  playbackMs,
  Player,
  QueueTicket,
  VariantId,
  variants,
} from '@bao/engine';

export type { EndReason, Invite, OnlineGame, QueueTicket };

// Time per move, how long a queue ticket stays fresh and how long invites last are remote
// settings (turnSeconds, matchmakingSeconds, inviteHours). A game keeps its own time per move.
const turnMsOf = (game: Pick<OnlineGame, 'turnMs'>) => game.turnMs ?? DEFAULT_SETTINGS.turnSeconds * 1000;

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

/** A new game keeps the time per move and the house cut in the settings when it starts. */
export function newGame(
  variant: VariantId,
  a: string,
  b: string,
  now: number,
  random = Math.random,
  s: GameSettings = DEFAULT_SETTINGS,
): OnlineGame {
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
    turnDeadline: now + s.turnSeconds * 1000,
    turnMs: s.turnSeconds * 1000,
    rake: s.rake,
    createdAt: now,
    updatedAt: now,
    rematchBy: [],
    rematchGameId: null,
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
    // The next player first watches this move play out; that time is on the house.
    turnDeadline: now + playbackMs(result.events) + turnMsOf(game),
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
export function pairOrWait(waiting: QueueTicket | null, uid: string, now: number, s: GameSettings = DEFAULT_SETTINGS): QueueOutcome {
  const fresh = waiting && now - waiting.since <= s.matchmakingSeconds * 1000;
  if (waiting && fresh && waiting.uid !== uid) return { kind: 'match', opponent: waiting.uid };
  return { kind: 'wait', ticket: { uid, since: now } };
}

/** No 0/O, 1/I/L: codes get read aloud and typed on phones. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;

export function makeInviteCode(random = Math.random): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)];
  return code;
}

/** Normalise what a person typed: case, spaces and dashes don't matter. */
export function normalizeCode(raw: unknown): string {
  if (typeof raw !== 'string') throw new GameError('invalid-argument', 'Enter an invite code');
  const code = raw.toUpperCase().replace(/[\s-]/g, '');
  if (code.length !== CODE_LENGTH || [...code].some((c) => !CODE_ALPHABET.includes(c))) {
    throw new GameError('invalid-argument', 'That doesn’t look like an invite code');
  }
  return code;
}

/** A private game; `stake` is what each player puts in (0 for league matches). */
export function newInvite(
  code: string,
  variant: VariantId,
  host: string,
  now: number,
  stake: number,
  s: GameSettings = DEFAULT_SETTINGS,
): Invite {
  return { code, variant, host, createdAt: now, expiresAt: now + s.inviteHours * 3_600_000, gameId: null, stake };
}

/** Is this code free to (re)use? Expired, unused invites can be replaced. */
export const inviteCodeFree = (existing: Invite | null, now: number) => !existing || (existing.gameId === null && now > existing.expiresAt);

/** Checks that `uid` may accept the invite. */
export function checkJoin(invite: Invite | null, uid: string, now: number): Invite {
  if (!invite) throw new GameError('not-found', 'No game with that code');
  if (invite.gameId) throw new GameError('failed-precondition', 'Someone already joined that game');
  if (now > invite.expiresAt) throw new GameError('failed-precondition', 'That invite has expired');
  if (invite.host === uid) throw new GameError('failed-precondition', 'That’s your own invite. Send it to a friend!');
  return invite;
}

export type RematchOutcome = { game: OnlineGame; start: false } | { game: OnlineGame; start: true; next: OnlineGame };

/** Record a rematch request; when both players have asked, start a new game with seats swapped. */
export function requestRematch(game: OnlineGame, uid: string, now: number): RematchOutcome {
  seatOf(game, uid);
  if (game.status !== 'finished') throw new GameError('failed-precondition', 'The game is still going');
  if (game.rematchGameId) throw new GameError('failed-precondition', 'The rematch already started');
  const rematchBy = [...new Set([...(game.rematchBy ?? []), uid])];
  const updated = { ...game, rematchBy, updatedAt: now };
  if (rematchBy.length < 2) return { game: updated, start: false };
  // Swap seats so the other player moves first this time.
  const next = newGame(game.variant, game.players[1], game.players[0], now, () => 0);
  return { game: updated, start: true, next };
}
