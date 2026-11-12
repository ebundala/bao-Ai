import type { Player } from '@bao/engine';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { GameView, ToolButton } from '@/components/GameView';
import { variantInfo } from '@/game/variants';
import { useMonetize } from '@/monetize/context';
import { addFriend, errorText } from '@/online/api';
import { useOnlineGame } from '@/online/useOnlineGame';
import { useTheme } from '@/theme';

const REASON = { timeout: ' on time', resign: ' by resignation', normal: '' } as const;

export default function OnlineGameScreen() {
  const t = useTheme();
  const { gameId } = useLocalSearchParams<{ gameId: string }>();
  const g = useOnlineGame(gameId);
  const [friendNote, setFriendNote] = useState<string | null>(null);
  const { afterGame } = useMonetize();

  // Both players asked for a rematch: follow them into the new game.
  const rematchId = g.game?.rematchGameId;
  useEffect(() => {
    if (rematchId) router.replace({ pathname: '/online/[gameId]', params: { gameId: rematchId } });
  }, [rematchId]);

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
  const other: Player = seat === 0 ? 1 : 0;
  const opponentName = game.names?.[other] ?? 'Opponent';
  const rating = (p: Player) => {
    const r = game.ratings?.[p];
    if (r === undefined) return '';
    const d = game.ratingDelta?.[p];
    return d === undefined || d === null ? ` (${r})` : ` (${r + d}, ${d >= 0 ? '+' : ''}${d})`;
  };
  const name = (p: Player) => (p === seat ? 'You' : opponentName) + rating(p);
  const befriend = () =>
    addFriend({ gameId }).then(
      (f) => setFriendNote(`${f.name} added to your friends`),
      (e) => setFriendNote(errorText(e)),
    );
  const askedBy = game.rematchBy ?? [];
  const iAsked = !!g.uid && askedBy.includes(g.uid);
  const theyAsked = askedBy.some((u) => u !== g.uid);
  const rematchLabel = iAsked ? 'Waiting for opponent…' : theyAsked ? 'Accept rematch' : 'Rematch';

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
        notice={
          g.error ??
          friendNote ??
          (game.status === 'finished' && theyAsked && !iAsked ? 'Your opponent wants a rematch!' : g.animating ? null : g.notice)
        }
        toolbar={
          game.status === 'active' ? (
            <ToolButton label="Resign" onPress={g.resign} />
          ) : (
            <>
              <ToolButton label={rematchLabel} disabled={iAsked} onPress={g.rematch} />
              <ToolButton label="Add friend" disabled={!!friendNote} onPress={befriend} />
              <ToolButton
                label="Home"
                onPress={() => {
                  afterGame();
                  router.dismissTo('/');
                }}
              />
            </>
          )
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
});
