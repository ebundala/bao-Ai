import type { GameEvent, GameState, Move, VariantId, Winner } from './types';

/**
 * Online play protocol shared by the app and Cloud Functions.
 * Game documents live at games/{gameId} and are written only by the server.
 */
export type EndReason = 'normal' | 'timeout' | 'resign';

/** Document stored at games/{gameId}. */
export interface OnlineGame {
  variant: VariantId;
  /** [South uid, North uid]. South moves first. */
  players: [string, string];
  state: GameState;
  /** Number of moves applied; clients send it back to reject stale moves. */
  seq: number;
  status: 'active' | 'finished';
  winner: Winner;
  endReason: EndReason | null;
  lastMove: Move | null;
  /** Events of the last move so the other client can animate it. */
  lastEvents: GameEvent[];
  /** Epoch ms by which the player to move must move. */
  turnDeadline: number;
  createdAt: number;
  updatedAt: number;
  /** Players who asked for a rematch after the game ended. */
  rematchBy?: string[];
  /** Set once both players asked: the new game's id. */
  rematchGameId?: string | null;
}

/** Document stored at queues/{variant}: at most one waiting player. */
export interface QueueTicket {
  uid: string;
  since: number;
}

/** Document at tickets/{uid}: tells a waiting player which game they were matched into. */
export interface Ticket {
  variant: VariantId;
  gameId: string | null;
  since: number;
}

/** Document at invites/{code}: a private game waiting for a friend. */
export interface Invite {
  code: string;
  variant: VariantId;
  /** uid of the player who created the invite. */
  host: string;
  createdAt: number;
  expiresAt: number;
  /** Set when the friend joins. */
  gameId: string | null;
}
