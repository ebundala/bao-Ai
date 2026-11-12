import { chooseMove, Level } from '@bao/ai';
import { GameEvent, GameState, getVariant, Move, Player, VariantId } from '@bao/engine';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Frame, framesFromEvents } from './playback';

export type Opponent = { kind: 'ai'; level: Level } | { kind: 'local' };

/** Human is South when playing the computer; the AI plays North. */
export const AI_PLAYER: Player = 1;

const restFrame = (s: GameState): Frame => ({
  pits: s.pits,
  stores: s.stores,
  hand: 0,
  active: null,
  ms: 0,
  captured: null,
});

/** Notable things that happened in a move, worth announcing. */
function noticeFor(events: GameEvent[], vsAi: boolean): string | null {
  const who = (p: Player) => (vsAi ? (p === AI_PLAYER ? 'The computer' : 'You') : p === 0 ? 'South' : 'North');
  const notes: string[] = [];
  for (const e of events) {
    if (e.type === 'nyumbaLost') notes.push(`${who(e.player)} lost ${vsAi && e.player !== AI_PLAYER ? 'your' : 'their'} nyumba`);
    if (e.type === 'phase' && e.phase === 'mtaji') notes.push('Stores are empty: the mtaji stage begins');
  }
  return notes.length ? notes.join(' · ') : null;
}

export function useLocalGame(variantId: VariantId, opponent: Opponent) {
  const variant = useMemo(() => getVariant(variantId), [variantId]);
  const [state, setState] = useState<GameState>(() => variant.initialState());
  const [frame, setFrame] = useState<Frame>(() => restFrame(state));
  const [animating, setAnimating] = useState(false);
  const [history, setHistory] = useState<GameState[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);

  const play = useCallback(
    (move: Move) => {
      if (animating || state.winner !== null) return;
      const { state: next, events } = variant.applyMove(state, move);
      const frames = framesFromEvents(state, events, next);
      setHistory((h) => [...h, state]);
      setNotice(noticeFor(events, opponent.kind === 'ai'));
      setAnimating(true);
      let i = 0;
      const step = () => {
        const f = frames[i++]!;
        setFrame(f);
        if (i < frames.length) {
          timer.current = setTimeout(step, f.ms);
        } else {
          setState(next);
          setAnimating(false);
        }
      };
      step();
    },
    [animating, state, variant, opponent.kind],
  );

  const isAiTurn = opponent.kind === 'ai' && state.toMove === AI_PLAYER && state.winner === null;

  // Let the computer move once the previous animation has finished.
  useEffect(() => {
    if (!isAiTurn || animating) return;
    const t = setTimeout(() => play(chooseMove(variant, state, opponent.kind === 'ai' ? opponent.level : 'easy')), 450);
    return () => clearTimeout(t);
  }, [isAiTurn, animating, state, variant, opponent, play]);

  const legalMoves = useMemo(
    () => (animating || isAiTurn ? [] : variant.legalMoves(state)),
    [animating, isAiTurn, state, variant],
  );

  const restart = useCallback(() => {
    stop();
    const s = variant.initialState();
    setState(s);
    setFrame(restFrame(s));
    setHistory([]);
    setNotice(null);
    setAnimating(false);
  }, [variant]);

  /** Undo back to the human's previous turn (two plies against the computer). */
  const undo = useCallback(() => {
    if (animating || history.length === 0) return;
    let h = history.slice();
    let target = h.pop()!;
    if (opponent.kind === 'ai') {
      while (target.toMove === AI_PLAYER && h.length > 0) target = h.pop()!;
      if (target.toMove === AI_PLAYER) return;
    }
    setHistory(h);
    setNotice(null);
    setState(target);
    setFrame(restFrame(target));
  }, [animating, history, opponent.kind]);

  return {
    variant,
    state,
    frame,
    animating,
    legalMoves,
    isAiTurn,
    notice,
    play,
    restart,
    undo,
    canUndo: history.length > 0 && !animating,
  };
}
