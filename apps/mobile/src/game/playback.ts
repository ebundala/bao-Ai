import { PLAYBACK, type GameEvent, type GameState, type Player } from '@bao/engine';

/** One visual step of a move: what the board shows at that moment. */
export interface Frame {
  pits: number[];
  stores: [number, number];
  /** Seeds currently "in hand" (being sown). */
  hand: number;
  /** Pit the hand is over, for highlighting. */
  active: number | null;
  /** Store the hand is over (sowing into or taking from it). */
  store: Player | null;
  /** Who is making the move being shown (their hand does the sowing). */
  mover: Player;
  /** How long to show this frame, in ms. */
  ms: number;
  /** Pit seeds were just captured from, for a flash. */
  captured: number | null;
}

// Shared with the server, which adds a move's playback time to the next player's clock.
const { PICK_MS, SOW_MS, CAPTURE_MS, MAX_TOTAL_MS } = PLAYBACK;
export { MAX_TOTAL_MS };

/**
 * Replays engine events on top of the state *before* the move, producing
 * frames to animate. The last frame always equals the final engine state.
 */
export function framesFromEvents(before: GameState, events: GameEvent[], after: GameState): Frame[] {
  const capturesToStore = !before.variant.startsWith('bao');
  const pits = before.pits.slice();
  const stores: [number, number] = [before.stores[0], before.stores[1]];
  let hand = 0;
  const frames: Frame[] = [];
  const push = (active: number | null, ms: number, captured: number | null = null, store: Player | null = null) =>
    frames.push({ pits: pits.slice(), stores: [stores[0], stores[1]], hand, active, store, mover: before.toMove, ms, captured });

  for (const e of events) {
    switch (e.type) {
      case 'pick':
        pits[e.pit]! -= e.count;
        hand += e.count;
        push(e.pit, PICK_MS);
        break;
      case 'pickStore':
        stores[e.player] -= e.count;
        hand += e.count;
        push(null, PICK_MS, null, e.player);
        break;
      case 'sow':
        pits[e.pit]!++;
        hand = Math.max(0, hand - 1);
        push(e.pit, SOW_MS);
        break;
      case 'sowStore':
        stores[e.player]++;
        hand = Math.max(0, hand - 1);
        push(null, SOW_MS, null, e.player);
        break;
      case 'capture':
        pits[e.from]! -= e.count;
        if (capturesToStore) stores[e.player] += e.count;
        else hand += e.count; // Bao: captured seeds are sown back from a kichwa
        push(e.from, CAPTURE_MS, e.from);
        break;
      case 'tax':
        pits[e.pit]! -= e.count;
        hand += e.count;
        push(e.pit, PICK_MS);
        break;
      default:
        break;
    }
  }

  const total = frames.reduce((t, f) => t + f.ms, 0);
  if (total > MAX_TOTAL_MS) {
    const k = MAX_TOTAL_MS / total;
    for (const f of frames) f.ms = Math.max(16, Math.round(f.ms * k));
  }
  frames.push({
    pits: after.pits.slice(),
    stores: [after.stores[0], after.stores[1]],
    hand: 0,
    active: null,
    store: null,
    // Still the mover's: their hand fades out over the last pit.
    mover: before.toMove,
    ms: 0,
    captured: null,
  });
  return frames;
}
