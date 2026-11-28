import type { GameEvent, GameState } from '@bao/engine';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Frame, framesFromEvents } from './playback';

export const restFrame = (s: GameState): Frame => ({
  pits: s.pits,
  stores: s.stores,
  hand: 0,
  active: null,
  store: null,
  mover: s.toMove,
  ms: 0,
  captured: null,
});

/** Plays a move's events as timed frames; `show` jumps straight to a state. */
export function useAnimator(initial: GameState) {
  const [frame, setFrame] = useState<Frame>(() => restFrame(initial));
  const [animating, setAnimating] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const animate = useCallback(
    (before: GameState, events: GameEvent[], after: GameState, onDone: () => void) => {
      stop();
      const frames = framesFromEvents(before, events, after);
      setAnimating(true);
      let i = 0;
      const step = () => {
        const f = frames[i++]!;
        setFrame(f);
        if (i < frames.length) {
          timer.current = setTimeout(step, f.ms);
        } else {
          timer.current = null;
          setAnimating(false);
          onDone();
        }
      };
      step();
    },
    [stop],
  );

  const show = useCallback(
    (s: GameState) => {
      stop();
      setAnimating(false);
      setFrame(restFrame(s));
    },
    [stop],
  );

  return { frame, animating, animate, show };
}
