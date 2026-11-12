import { chooseMove, Level } from '@bao/ai';
import { GameEvent, GameState, getVariant, Move, Player, VariantId } from '@bao/engine';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { t } from '@/i18n';
import { useAnimator } from './useAnimator';

export type Opponent = { kind: 'ai'; level: Level } | { kind: 'local' };

/** Human is South when playing the computer; the AI plays North. */
export const AI_PLAYER: Player = 1;

/** Notable things that happened in a move, worth announcing. */
export function noticeFor(events: GameEvent[], who: (p: Player) => string, mine: (p: Player) => boolean): string | null {
  const notes: string[] = [];
  for (const e of events) {
    if (e.type === 'nyumbaLost') {
      notes.push(t(mine(e.player) ? 'notice.lostYourNyumba' : 'notice.lostTheirNyumba', { who: who(e.player) }));
    }
    if (e.type === 'phase' && e.phase === 'mtaji') notes.push(t('notice.mtaji'));
  }
  return notes.length ? notes.join(' · ') : null;
}

export function useLocalGame(variantId: VariantId, opponent: Opponent) {
  const variant = useMemo(() => getVariant(variantId), [variantId]);
  const [state, setState] = useState<GameState>(() => variant.initialState());
  const { frame, animating, animate, show } = useAnimator(state);
  const [history, setHistory] = useState<GameState[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const vsAi = opponent.kind === 'ai';

  const play = useCallback(
    (move: Move) => {
      if (animating || state.winner !== null) return;
      const { state: next, events } = variant.applyMove(state, move);
      setHistory((h) => [...h, state]);
      setNotice(
        noticeFor(
          events,
          (p) => (vsAi ? t(p === AI_PLAYER ? 'who.theComputer' : 'game.you') : t(p === 0 ? 'game.south' : 'game.north')),
          (p) => vsAi && p !== AI_PLAYER,
        ),
      );
      animate(state, events, next, () => setState(next));
    },
    [animating, state, variant, vsAi, animate],
  );

  const isAiTurn = opponent.kind === 'ai' && state.toMove === AI_PLAYER && state.winner === null;

  // Let the computer move once the previous animation has finished.
  useEffect(() => {
    if (!isAiTurn || animating) return;
    const level = opponent.kind === 'ai' ? opponent.level : 'easy';
    const t = setTimeout(() => play(chooseMove(variant, state, level)), 450);
    return () => clearTimeout(t);
  }, [isAiTurn, animating, state, variant, opponent, play]);

  const legalMoves = useMemo(
    () => (animating || isAiTurn ? [] : variant.legalMoves(state)),
    [animating, isAiTurn, state, variant],
  );

  const restart = useCallback(() => {
    const s = variant.initialState();
    setState(s);
    show(s);
    setHistory([]);
    setNotice(null);
  }, [variant, show]);

  /** Undo back to the human's previous turn (two plies against the computer). */
  const undo = useCallback(() => {
    if (animating || history.length === 0) return;
    const h = history.slice();
    let target = h.pop()!;
    if (vsAi) {
      while (target.toMove === AI_PLAYER && h.length > 0) target = h.pop()!;
      if (target.toMove === AI_PLAYER) return;
    }
    setHistory(h);
    setNotice(null);
    setState(target);
    show(target);
  }, [animating, history, vsAi, show]);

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
