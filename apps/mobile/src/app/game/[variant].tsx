import type { Level } from '@bao/ai';
import type { Player, VariantId } from '@bao/engine';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { GameView, ToolButton } from '@/components/GameView';
import { useMonetize } from '@/monetize/context';
import { AI_PLAYER, Opponent, useLocalGame } from '@/game/useLocalGame';
import { VARIANTS, variantInfo } from '@/game/variants';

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
  // Ads only ever appear between games: when starting a new one after a finished game.
  const newGame = () => {
    if (state.winner !== null) afterGame();
    game.restart();
  };

  const vsAi = opponent.kind === 'ai';
  const name = (p: Player) => (vsAi ? (p === AI_PLAYER ? 'Computer' : 'You') : p === 0 ? 'South' : 'North');

  let status: string;
  if (state.winner !== null && !animating) {
    status =
      state.winner === 'draw'
        ? 'Draw!'
        : vsAi
          ? state.winner === AI_PLAYER
            ? 'The computer wins'
            : 'You win!'
          : `${name(state.winner)} wins!`;
  } else if (animating) {
    status = frame.hand > 0 ? `Sowing… ${frame.hand} in hand` : 'Sowing…';
  } else if (isAiTurn) {
    status = 'Computer is thinking…';
  } else {
    status = vsAi ? 'Your turn' : `${name(state.toMove)} to move`;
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
        status={status}
        notice={animating ? null : game.notice}
        toolbar={
          <>
            <ToolButton label="Undo" disabled={!game.canUndo} onPress={game.undo} />
            <ToolButton label="New game" onPress={newGame} />
          </>
        }
      />
    </>
  );
}
