import type { GameEvent } from './types';

/**
 * How long the app takes to show a move: one step per pick, seed sown and capture, slow
 * enough for an onlooker to follow the hand. Shared with the server, which adds this to
 * the next player's clock so watching the opponent's move doesn't eat into their time.
 */
export const PLAYBACK = {
  PICK_MS: 700,
  SOW_MS: 450,
  CAPTURE_MS: 1000,
  /** Long Bao relay chains are sped up so a move never plays for longer than this. */
  MAX_TOTAL_MS: 20_000,
} as const;

/** Time per event before the overall cap. */
export function eventMs(e: GameEvent): number {
  switch (e.type) {
    case 'pick':
    case 'pickStore':
    case 'tax':
      return PLAYBACK.PICK_MS;
    case 'sow':
    case 'sowStore':
      return PLAYBACK.SOW_MS;
    case 'capture':
      return PLAYBACK.CAPTURE_MS;
    default:
      return 0;
  }
}

/** Total time the app spends showing these events (after speeding up long chains). */
export function playbackMs(events: GameEvent[]): number {
  return Math.min(
    PLAYBACK.MAX_TOTAL_MS,
    events.reduce((t, e) => t + eventMs(e), 0),
  );
}
