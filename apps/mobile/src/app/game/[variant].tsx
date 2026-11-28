import type { Level } from '@bao/ai';
import type { Player, VariantId } from '@bao/engine';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { GameView, ToolButton } from '@/components/GameView';
import { useMonetize } from '@/monetize/context';
import { track } from '@/monitoring/analytics';
import { AI_PLAYER, Opponent, useLocalGame } from '@/game/useLocalGame';
import { VARIANTS, variantInfo } from '@/game/variants';
import { useT } from '@/i18n';

export default function LocalGameScreen() {
  const params = useLocalSearchParams<{ variant: string; opponent?: string }>();
  const variantId = (VARIANTS.some((v) => v.id === params.variant) ? params.variant : 'kalah') as VariantId;
  const opponent: Opponent = useMemo(
    () => (params.opponent === 'local' ? { kind: 'local' } : { kind: 'ai', level: (params.opponent as Level) ?? 'medium' }),
    [params.opponent],
  );
  const info = variantInfo(variantId);
  const game = useLocalGame(variantId, opponent);
  const { state, frame, animating, isAiTurn } = game;
  const { afterGame } = useMonetize();
  const tr = useT();
  // Ads only ever appear between games: when starting a new one after a finished game.
  const newGame = () => {
    if (state.winner !== null) afterGame();
    game.restart();
  };

  const vsAi = opponent.kind === 'ai';
  useEffect(() => {
    if (state.winner === null) return;
    const result = state.winner === 'draw' ? 'draw' : !vsAi ? 'local' : state.winner === AI_PLAYER ? 'loss' : 'win';
    track('game finished', { variant: variantId, mode: vsAi ? opponent.level : 'local', result });
  }, [state.winner]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = (p: Player) =>
    vsAi ? tr(p === AI_PLAYER ? 'game.computer' : 'game.you') : tr(p === 0 ? 'game.south' : 'game.north');

  let status: string;
  if (state.winner !== null && !animating) {
    status =
      state.winner === 'draw'
        ? tr('game.draw')
        : vsAi
          ? tr(state.winner === AI_PLAYER ? 'game.computerWins' : 'game.youWin')
          : tr('game.wins', { name: name(state.winner) });
  } else if (animating) {
    status = frame.hand > 0 ? tr('game.sowingHand', { n: frame.hand }) : tr('game.sowing');
  } else if (isAiTurn) {
    status = tr('game.thinking');
  } else {
    status = vsAi ? tr('game.yourTurn') : tr('game.toMove', { name: name(state.toMove) });
  }

  return (
    <>
      <Stack.Screen options={{ title: info.title }} />
      <GameView
        info={info}
        variant={game.variant}
        state={state}
        frame={frame}
        legalMoves={game.legalMoves}
        onPlay={game.play}
        bottom={0}
        name={name}
        bot={vsAi}
        botLevel={opponent.kind === 'ai' ? opponent.level : undefined}
        localPair={opponent.kind === 'local'}
        status={status}
        over={state.winner !== null && !animating}
        notice={animating ? null : game.notice}
        toolbar={
          <>
            <ToolButton label={tr('game.undo')} disabled={!game.canUndo} onPress={game.undo} />
            <ToolButton label={tr('game.newGame')} onPress={newGame} />
            <ToolButton
              label={tr('game.rules')}
              onPress={() => router.push({ pathname: '/guide/[topic]', params: { topic: variantId } })}
            />
          </>
        }
      />
    </>
  );
}
