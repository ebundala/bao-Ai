import type { Player } from '@bao/engine';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { GameView, ToolButton } from '@/components/GameView';
import { variantInfo } from '@/game/variants';
import { useOnlineGame } from '@/online/useOnlineGame';
import { useTheme } from '@/theme';

const REASON = { timeout: ' on time', resign: ' by resignation', normal: '' } as const;

export default function OnlineGameScreen() {
  const t = useTheme();
  const { gameId } = useLocalSearchParams<{ gameId: string }>();
  const g = useOnlineGame(gameId);

  if (!g.game || !g.variant || g.seat === null) {
    return (
      <View style={[styles.center, { backgroundColor: t.bg }]}>
        <Stack.Screen options={{ title: 'Online game' }} />
        {g.error ? (
          <Text style={{ color: t.capture, textAlign: 'center' }}>{g.error}</Text>
        ) : (
          <ActivityIndicator color={t.accent} />
        )}
      </View>
    );
  }

  const { game, seat } = g;
  const info = variantInfo(game.variant);
  const name = (p: Player) => (p === seat ? 'You' : 'Opponent');

  let status: string;
  if (game.status === 'finished' && !g.animating) {
    const reason = REASON[game.endReason ?? 'normal'];
    status = game.winner === 'draw' ? 'Draw!' : game.winner === seat ? `You win${reason}!` : `You lost${reason}`;
  } else if (g.animating) {
    status = g.frame.hand > 0 ? `Sowing… ${g.frame.hand} in hand` : 'Sowing…';
  } else {
    status = `${g.myTurn ? 'Your turn' : 'Opponent’s turn'} · ${g.secondsLeft}s`;
  }

  return (
    <>
      <Stack.Screen options={{ title: `${info.title} · online` }} />
      <GameView
        info={info}
        variant={g.variant}
        state={game.state}
        frame={g.frame}
        legalMoves={g.legalMoves}
        onPlay={g.play}
        bottom={seat}
        name={name}
        status={status}
        notice={g.error ?? (g.animating ? null : g.notice)}
        toolbar={
          game.status === 'active' ? (
            <ToolButton label="Resign" onPress={g.resign} />
          ) : (
            <ToolButton label="Back to lobby" onPress={() => router.replace('/online')} />
          )
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
});
