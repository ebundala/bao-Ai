import { getVariant, kalah, Move, OnlineGame, Player } from '@bao/engine';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAnimator } from '@/game/useAnimator';
import { t } from '@/i18n';
import { noticeFor } from '@/game/useLocalGame';
import { claimTimeout, errorText, requestRematch, resign as resignCall, submitMove, watchGame } from './api';
import { registerForPush } from './push';
import { ensureSignedIn } from './firebase';

/** Extra wait after the opponent's deadline before claiming the win, to allow for clock skew. */
const CLAIM_GRACE_MS = 2000;

/**
 * Follows games/{gameId}. The server is the source of truth: our own moves are
 * animated straight away (the engine is deterministic, so the server reaches the
 * same state), the opponent's moves are animated from `lastEvents`, and anything
 * unexpected (rejected move, missed updates) snaps the board to the server state.
 */
export function useOnlineGame(gameId: string) {
  const [uid, setUid] = useState<string | null>(null);
  const [server, setServer] = useState<OnlineGame | null>(null);
  const [shown, setShown] = useState<OnlineGame | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  // Placeholder until the first snapshot arrives; nothing is rendered from it.
  const { frame, animating, animate, show } = useAnimator(kalah.initialState());
  const claimed = useRef(false);

  useEffect(() => {
    ensureSignedIn().then(
      (id) => {
        setUid(id);
        registerForPush();
      },
      (e) => setError(errorText(e)),
    );
  }, []);

  useEffect(() => {
    if (!uid) return;
    // A rematch can reuse this screen with a new gameId: start from a clean slate.
    setServer(null);
    setShown(null);
    setNotice(null);
    setError(null);
    claimed.current = false;
    return watchGame(gameId, setServer, (e) => setError(errorText(e)));
  }, [uid, gameId]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const seat = useMemo((): Player | null => {
    if (!server || !uid) return null;
    const i = server.players.indexOf(uid);
    return i < 0 ? null : (i as Player);
  }, [server, uid]);
  const variant = useMemo(() => (server ? getVariant(server.variant) : null), [server?.variant]);

  // Bring what's on screen up to date with the server.
  useEffect(() => {
    if (!server || animating) return;
    if (!shown) {
      setShown(server);
      show(server.state);
      return;
    }
    if (server.seq === shown.seq + 1 && server.lastEvents.length > 0) {
      setNotice(
        noticeFor(
          server.lastEvents,
          (p) => t(p === seat ? 'game.you' : 'who.yourOpponent'),
          (p) => p === seat,
        ),
      );
      animate(shown.state, server.lastEvents, server.state, () => setShown(server));
    } else if (server !== shown) {
      setShown(server);
      show(server.state);
    }
  }, [server, shown, animating, animate, show, seat]);

  const myTurn = !!shown && shown.status === 'active' && seat !== null && shown.state.toMove === seat;

  const play = useCallback(
    (move: Move) => {
      if (!shown || !variant || animating || pending || !myTurn) return;
      const { state: next, events } = variant.applyMove(shown.state, move);
      const optimistic: OnlineGame = {
        ...shown,
        state: next,
        seq: shown.seq + 1,
        lastMove: move,
        lastEvents: events,
        winner: next.winner,
        status: next.winner !== null ? 'finished' : 'active',
      };
      setError(null);
      setNotice(noticeFor(events, (p) => t(p === seat ? 'game.you' : 'who.yourOpponent'), (p) => p === seat));
      setPending(true);
      animate(shown.state, events, next, () => setShown(optimistic));
      submitMove({ gameId, move, expectedSeq: shown.seq })
        .catch((e) => {
          setError(errorText(e));
          // Drop the optimistic move; the sync effect redraws the server state.
          setShown(null);
          if (server) show(server.state);
        })
        .finally(() => setPending(false));
    },
    [shown, variant, animating, pending, myTurn, gameId, server, seat, animate, show],
  );

  const rematch = useCallback(() => {
    requestRematch({ gameId }).catch((e) => setError(errorText(e)));
  }, [gameId]);

  const resign = useCallback(() => {
    resignCall({ gameId }).catch((e) => setError(errorText(e)));
  }, [gameId]);

  // If the opponent's clock runs out, claim the win (the server also sweeps these).
  useEffect(() => {
    if (!shown || shown.status !== 'active' || seat === null || shown.state.toMove === seat) return;
    if (now > shown.turnDeadline + CLAIM_GRACE_MS && !claimed.current) {
      claimed.current = true;
      claimTimeout({ gameId }).catch(() => (claimed.current = false));
    }
  }, [now, shown, seat, gameId]);

  const legalMoves = useMemo(
    () => (variant && shown && myTurn && !animating && !pending ? variant.legalMoves(shown.state) : []),
    [variant, shown, myTurn, animating, pending],
  );

  const secondsLeft = shown ? Math.max(0, Math.ceil((shown.turnDeadline - now) / 1000)) : 0;

  return { uid, game: shown, variant, seat, frame, animating, pending, legalMoves, myTurn, secondsLeft, error, notice, play, resign, rematch };
}
