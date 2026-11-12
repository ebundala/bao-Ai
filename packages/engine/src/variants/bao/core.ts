import { Dir, GameEvent, GameState, Move, Player } from '../../types';
import { sum } from '../../util';

/**
 * Shared Bao board model (4 rows x 8 pits), same coordinates as the 2017 Cocos version:
 *
 *   y=3  North back   (x 0..7)
 *   y=2  North front  <- nyumba at x=3
 *   y=1  South front  <- nyumba at x=4
 *   y=0  South back
 *
 * pit index = y * 8 + x.
 *
 * Each player sows around a 16-pit ring made of their own two rows:
 *   ring 0..7  = front row, x = 0..7
 *   ring 8..15 = back row,  x = 7..0
 * Dir +1 moves along the front row toward x=7, -1 toward x=0.
 * Kichwa = front pits x=0 (L) and x=7 (R); kimbi = front pits x=1 and x=6.
 */
export const BAO_PITS = 32;
export const MAX_SOW_STEPS = 5000;

export const pitIndex = (x: number, y: number) => y * 8 + x;
export const pitX = (pit: number) => pit % 8;
export const pitY = (pit: number) => Math.floor(pit / 8);
export const baoOwner = (pit: number): Player => (pitY(pit) < 2 ? 0 : 1);
export const frontY = (p: Player) => (p === 0 ? 1 : 2);
export const backY = (p: Player) => (p === 0 ? 0 : 3);
export const isFront = (pit: number) => pitY(pit) === 1 || pitY(pit) === 2;
export const opposite = (pit: number) => pitIndex(pitX(pit), pitY(pit) === 1 ? 2 : 1);
export const nyumbaPit = (p: Player) => (p === 0 ? pitIndex(4, 1) : pitIndex(3, 2));
export const kichwaPit = (p: Player, side: 'L' | 'R') => pitIndex(side === 'L' ? 0 : 7, frontY(p));
export const isKichwa = (pit: number) => isFront(pit) && (pitX(pit) === 0 || pitX(pit) === 7);
export const isKimbi = (pit: number) => isFront(pit) && (pitX(pit) === 1 || pitX(pit) === 6);

export function ringToPit(p: Player, r: number): number {
  const rr = ((r % 16) + 16) % 16;
  return rr < 8 ? pitIndex(rr, frontY(p)) : pitIndex(15 - rr, backY(p));
}

export function pitToRing(pit: number): number {
  const x = pitX(pit);
  return isFront(pit) ? x : 15 - x;
}

export const ownPits = (p: Player) => Array.from({ length: 16 }, (_, r) => ringToPit(p, r));
export const frontPits = (p: Player) => Array.from({ length: 8 }, (_, x) => pitIndex(x, frontY(p)));
export const frontSeeds = (s: GameState, p: Player) => sum(frontPits(p).map((i) => s.pits[i]!));

/**
 * Sow `count` seeds around player p's ring.
 * inclusive=true puts the first seed into `startPit` (sowing captured seeds from a kichwa);
 * otherwise sowing begins in the next pit. Returns the pit that received the last seed.
 */
export function sowRing(
  s: GameState,
  p: Player,
  startPit: number,
  count: number,
  dir: Dir,
  inclusive: boolean,
  events: GameEvent[],
): number {
  let r = pitToRing(startPit) + (inclusive ? -dir : 0);
  let last = startPit;
  for (let i = 0; i < count; i++) {
    r += dir;
    last = ringToPit(p, r);
    s.pits[last]!++;
    events.push({ type: 'sow', pit: last });
  }
  return last;
}

/** Where the last seed of a plain (exclusive) sowing of `count` seeds would land. */
export function landingPit(p: Player, startPit: number, count: number, dir: Dir): number {
  return ringToPit(p, pitToRing(startPit) + dir * count);
}

/** Kichwa that captured seeds are sown from, given where the capture happened. */
export function captureKichwa(capturePit: number, dir: Dir, firstCapture: boolean, choice?: 'L' | 'R'): 'L' | 'R' | null {
  const x = pitX(capturePit);
  if (x <= 1) return 'L';
  if (x >= 6) return 'R';
  if (!firstCapture) return dir === 1 ? 'L' : 'R';
  return choice ?? null;
}

export const kichwaDir = (k: 'L' | 'R'): Dir => (k === 'L' ? 1 : -1);

/** Front pit `pit` (now holding the last seed) captures if it was occupied and the opposite pit has seeds. */
export const capturesAt = (s: GameState, pit: number) =>
  isFront(pit) && s.pits[pit]! > 1 && s.pits[opposite(pit)]! > 0;

export interface SowOptions {
  /** A capture already happened this turn (namua placement capture), so later middle captures keep direction. */
  firstCaptureDone?: boolean;
  /** Return true to end the turn instead of relay-sowing from `pit` (namua nyumba stop). */
  stopAt?: (pit: number) => boolean;
}

/** Why a sowing sequence ended. */
export type SowEnd = 'empty' | 'stopped' | 'limit';

/**
 * Mtaji-style continuation after seeds have been sown and the last seed
 * landed in `last`. Handles capture chains (if `capturing`) and relay
 * sowing (endelea). Mutates `s`.
 */
export function continueSowing(
  s: GameState,
  me: Player,
  last: number,
  dir: Dir,
  capturing: boolean,
  kichwaChoice: 'L' | 'R' | undefined,
  events: GameEvent[],
  opts: SowOptions = {},
): SowEnd {
  const { stopAt } = opts;
  let firstCapture = !opts.firstCaptureDone;
  for (let steps = 0; steps < MAX_SOW_STEPS; steps++) {
    if (s.pits[last]! <= 1) return 'empty'; // landed in an empty pit: turn over
    if (capturing && capturesAt(s, last)) {
      const from = opposite(last);
      const count = s.pits[from]!;
      s.pits[from] = 0;
      events.push({ type: 'capture', from, count, player: me });
      const k = captureKichwa(last, dir, firstCapture, kichwaChoice) ?? 'L';
      firstCapture = false;
      dir = kichwaDir(k);
      last = sowRing(s, me, kichwaPit(me, k), count, dir, true, events);
      continue;
    }
    if (stopAt?.(last)) return 'stopped';
    const hand = s.pits[last]!;
    s.pits[last] = 0;
    events.push({ type: 'pick', pit: last, count: hand });
    last = sowRing(s, me, last, hand, dir, false, events);
  }
  return 'limit';
}

/** Mtaji-stage legal moves (no seeds in store). Used by Kujifunza and Kiswahili. */
export function mtajiMoves(s: GameState): Move[] {
  const me = s.toMove;
  const capture: Move[] = [];
  for (const pit of ownPits(me)) {
    const n = s.pits[pit]!;
    if (n < 2 || n > 15) continue;
    for (const dir of [1, -1] as Dir[]) {
      const land = landingPit(me, pit, n, dir);
      // n <= 15 visits each ring pit at most once, so `land` ends with its old count + 1.
      if (isFront(land) && s.pits[land]! >= 1 && s.pits[opposite(land)]! > 0) {
        if (captureKichwa(land, dir, true) === null) {
          capture.push({ pit, dir, kichwa: 'L' }, { pit, dir, kichwa: 'R' });
        } else {
          capture.push({ pit, dir });
        }
      }
    }
  }
  if (capture.length > 0) return capture;

  const withSeeds = (pits: number[]) => pits.filter((p) => s.pits[p]! >= 2);
  let starts = withSeeds(frontPits(me));
  if (starts.length === 0) starts = withSeeds(ownPits(me));
  return starts.flatMap((pit) => [
    { pit, dir: 1 as Dir },
    { pit, dir: -1 as Dir },
  ]);
}

/** Apply a mtaji move (already validated). Mutates `s`. */
export function playMtaji(s: GameState, move: Move, events: GameEvent[]): void {
  const me = s.toMove;
  const dir = move.dir!;
  const hand = s.pits[move.pit]!;
  const land = landingPit(me, move.pit, hand, dir);
  const capturing = isFront(land) && s.pits[land]! >= 1 && s.pits[opposite(land)]! > 0 && hand <= 15;
  s.pits[move.pit] = 0;
  events.push({ type: 'pick', pit: move.pit, count: hand });
  const last = sowRing(s, me, move.pit, hand, dir, false, events);
  continueSowing(s, me, last, dir, capturing, move.kichwa, events);
}
