import { winnings, type Player } from '@bao/engine';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { GameView, ToolButton } from '@/components/GameView';
import { variantInfo } from '@/game/variants';
import { useT } from '@/i18n';
import { useMonetize } from '@/monetize/context';
import { track } from '@/monitoring/analytics';
import { addFriend, errorText } from '@/online/api';
import { useOpenGame } from '@/online/notifications';
import { useChat } from '@/online/useChat';
import { useOnlineGame } from '@/online/useOnlineGame';
import { fonts, useTheme } from '@/theme';
import { Backdrop } from '@/ui';


export default function OnlineGameScreen() {
  const t = useTheme();
  const tr = useT();
  const { gameId } = useLocalSearchParams<{ gameId: string }>();
  const g = useOnlineGame(gameId);
  // On this board, its own "your turn" notifications would only repeat what's in front of the player.
  useOpenGame(gameId);
  const chat = useChat(gameId, g.uid);
  const [friendNote, setFriendNote] = useState<string | null>(null);
  const { afterGame } = useMonetize();

  // Both players asked for a rematch: follow them into the new game.
  const finished = g.game?.status === 'finished';
  useEffect(() => {
    if (!finished || !g.game || g.seat === null) return;
    const w = g.game.winner;
    track('game finished', {
      variant: g.game.variant,
      mode: 'online',
      result: w === 'draw' ? 'draw' : w === g.seat ? 'win' : 'loss',
      reason: g.game.endReason ?? 'normal',
    });
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  const rematchId = g.game?.rematchGameId;
  useEffect(() => {
    if (rematchId) router.replace({ pathname: '/online/[gameId]', params: { gameId: rematchId } });
  }, [rematchId]);

  if (!g.game || !g.variant || g.seat === null) {
    return (
      <View style={styles.center}>
        <Backdrop sky="board" />
        <Stack.Screen options={{ title: tr('online.title') }} />
        {g.error ? (
          <Text style={{ color: t.danger, textAlign: 'center', fontFamily: fonts.black }}>{g.error}</Text>
        ) : (
          <ActivityIndicator size="large" color={t.accent} />
        )}
      </View>
    );
  }

  const { game, seat } = g;
  const info = variantInfo(game.variant);
  const other: Player = seat === 0 ? 1 : 0;
  const opponentName = game.names?.[other] ?? tr('game.opponent');
  const rating = (p: Player) => {
    const r = game.ratings?.[p];
    if (r === undefined) return undefined;
    const d = game.ratingDelta?.[p];
    return d === undefined || d === null ? `${r}` : `${r + d} (${d >= 0 ? '+' : ''}${d})`;
  };
  const name = (p: Player) => (p === seat ? tr('game.you') : opponentName);
  const befriend = () =>
    addFriend({ gameId }).then(
      (f) => setFriendNote(tr('game.friendAdded', { name: f.name })),
      (e) => setFriendNote(errorText(e)),
    );
  const askedBy = game.rematchBy ?? [];
  const iAsked = !!g.uid && askedBy.includes(g.uid);
  const theyAsked = askedBy.some((u) => u !== g.uid);
  const rematchLabel = tr(iAsked ? 'game.waitingOpponent' : theyAsked ? 'game.acceptRematch' : 'game.rematch');

  let status: string;
  if (game.status === 'finished' && !g.animating) {
    const why = game.endReason === 'timeout' || game.endReason === 'resign' ? tr(`reason.${game.endReason}`) : null;
    status =
      game.winner === 'draw'
        ? tr('game.draw')
        : game.winner === seat
          ? why
            ? tr('game.youWinReason', { reason: why })
            : tr('game.youWin')
          : why
            ? tr('game.youLostReason', { reason: why })
            : tr('game.youLost');
    // Winner takes the pot less the house cut; a draw hands the stakes back.
    if (game.stake) {
      const pot =
        game.winner === 'draw'
          ? tr('game.potBack')
          : tr(game.winner === seat ? 'game.potWon' : 'game.potLost', { n: game.winner === seat ? winnings(game.stake, game.rake) : game.stake });
      status = `${status} · ${pot}`;
    }
  } else if (g.animating) {
    status = g.frame.hand > 0 ? tr('game.sowingHand', { n: g.frame.hand }) : tr('game.sowing');
  } else {
    status = tr(g.myTurn ? 'game.yourTurn' : 'game.opponentTurn');
  }

  return (
    <>
      <Stack.Screen options={{ title: game.league ? `${tr('league.match')} · ${info.title}` : tr('game.onlineTitle', { title: info.title }) }} />
      <GameView
        info={info}
        variant={g.variant}
        state={game.state}
        frame={g.frame}
        legalMoves={g.legalMoves}
        onPlay={g.play}
        bottom={seat}
        name={name}
        detail={rating}
        chat={chat}
        status={status}
        clock={game.status === 'active' && !g.animating ? g.secondsLeft : null}
        over={game.status === 'finished' && !g.animating}
        attention={game.status === 'finished' && theyAsked && !iAsked && !game.league}
        notice={
          g.error ??
          friendNote ??
          (game.status === 'finished' && theyAsked && !iAsked ? tr('game.wantsRematch') : g.animating ? null : g.notice)
        }
        showLeave={game.status === 'active'}
        toolbar={
          game.status === 'active' ? (
            <>
              <ToolButton label={tr('game.resign')} onPress={g.resign} />
              <ToolButton
                label={tr('game.rules')}
                onPress={() => router.push({ pathname: '/guide/[topic]', params: { topic: game.variant } })}
              />
            </>
          ) : (
            <>
              {game.league ? (
                <ToolButton
                  label={tr('league.back')}
                  onPress={() => router.dismissTo({ pathname: '/leagues/[id]', params: { id: game.league!.id } })}
                />
              ) : (
                <ToolButton label={rematchLabel} disabled={iAsked} onPress={g.rematch} />
              )}
              <ToolButton label={tr('game.addFriend')} disabled={!!friendNote} onPress={befriend} />
              <ToolButton
                label={tr('game.home')}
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
