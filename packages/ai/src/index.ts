import { GameState, Move, Player, Variant, other } from '@bao/engine';

export type Level = 'easy' | 'medium' | 'hard';

export interface BotOptions {
  /** Random source in [0, 1); inject for reproducible games and tests. */
  random?: () => number;
  /** Override the search depth used for 'hard'. */
  depth?: number;
}

const WIN = 1_000_000;

/** Material evaluation from `p`'s point of view. */
export function evaluate(v: Variant<any>, s: GameState, p: Player): number {
  if (s.winner === p) return WIN;
  if (s.winner === other(p)) return -WIN;
  if (s.winner === 'draw') return 0;
  let mine = s.stores[p];
  let theirs = s.stores[other(p)];
  if (s.variant.startsWith('bao')) {
    // In Bao seeds on your side are your material; captured seeds stay in play.
    s.pits.forEach((n, i) => (v.owner(i) === p ? (mine += n) : (theirs += n)));
  }
  return mine - theirs;
}

/** Depth-limited negamax with alpha-beta. Handles extra turns (Kalah) via `toMove`. */
function search(v: Variant<any>, s: GameState, depth: number, alpha: number, beta: number): number {
  if (depth === 0 || s.winner !== null) return evaluate(v, s, s.toMove);
  let best = -Infinity;
  for (const m of v.legalMoves(s)) {
    const next = v.applyMove(s, m).state;
    const score = next.toMove === s.toMove
      ? search(v, next, depth - 1, alpha, beta)
      : -search(v, next, depth - 1, -beta, -alpha);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

const defaultDepth = (s: GameState) => (s.variant.startsWith('bao') ? 3 : 7);

export function chooseMove(v: Variant<any>, s: GameState, level: Level, opts: BotOptions = {}): Move {
  const random = opts.random ?? Math.random;
  const moves = v.legalMoves(s);
  if (moves.length === 0) throw new Error('No legal moves');
  if (level === 'easy') return moves[Math.floor(random() * moves.length)]!;

  const depth = level === 'medium' ? 1 : (opts.depth ?? defaultDepth(s));
  let best: Move[] = [];
  let bestScore = -Infinity;
  for (const m of moves) {
    const next = v.applyMove(s, m).state;
    const score = next.toMove === s.toMove
      ? search(v, next, depth - 1, -Infinity, Infinity)
      : -search(v, next, depth - 1, -Infinity, Infinity);
    if (score > bestScore) {
      bestScore = score;
      best = [m];
    } else if (score === bestScore) {
      best.push(m);
    }
  }
  // Break ties randomly so bots don't feel scripted.
  return best[Math.floor(random() * best.length)]!;
}
