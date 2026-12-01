import { type Ticket, type VariantId } from '@bao/engine';
import { router, Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { StakeNote, useStake, useTable } from '@/components/Stake';
import { useSettings } from '@/online/account';
import { VARIANTS, variantInfo } from '@/game/variants';
import { useT } from '@/i18n';
import { track } from '@/monitoring/analytics';
import { errorText, joinQueue, leaveQueue, watchTicket } from '@/online/api';
import { ensureSignedIn, usingEmulators } from '@/online/firebase';
import { fonts, useTheme } from '@/theme';
import { Btn, Chip, Icon, Label, Screen } from '@/ui';

/** After this long without an opponent, offer a game against the computer. */

export default function OnlineLobby() {
  const t = useTheme();
  const tr = useT();
  const [variant, setVariant] = useState<VariantId>(VARIANTS[0]!.id);
  const [searching, setSearching] = useState(false);
  const [waited, setWaited] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const settings = useSettings();
  const [picked, setStake] = useState(settings.stakeTables[0]!);
  const stake = useTable(picked);
  const { short } = useStake(stake);
  // The queue (game and table) we're waiting in, to leave it again.
  const queued = useRef<{ variant: VariantId; stake: number } | null>(null);
  // Only follow tickets written for this search, not leftovers from an old match.
  const waitingSince = useRef<number | null>(null);
  const latestTicket = useRef<Ticket | null>(null);

  const followTicket = () => {
    const ticket = latestTicket.current;
    if (ticket?.gameId && waitingSince.current !== null && ticket.since >= waitingSince.current) goToGame(ticket.gameId);
  };

  const goToGame = (gameId: string) => {
    track('online matched', { variant, stake, waitedSeconds: Math.floor(waited / 1000) });
    queued.current = null;
    waitingSince.current = null;
    setSearching(false);
    router.replace({ pathname: '/online/[gameId]', params: { gameId, variant } });
  };

  const cancel = async () => {
    const q = queued.current;
    queued.current = null;
    waitingSince.current = null;
    setSearching(false);
    if (q) await leaveQueue(q).catch(() => {});
  };

  // Leave the queue if the screen closes while searching.
  useEffect(
    () => () => {
      if (queued.current) leaveQueue(queued.current).catch(() => {});
    },
    [],
  );

  useEffect(() => {
    if (!searching) return;
    const started = Date.now();
    const timer = setInterval(() => setWaited(Date.now() - started), 1000);
    let unsubscribe = () => {};
    ensureSignedIn().then((uid) => {
      unsubscribe = watchTicket(
        uid,
        (ticket) => {
          latestTicket.current = ticket;
          followTicket();
        },
        (e) => setError(errorText(e)),
      );
    });
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, [searching]);

  const find = async () => {
    setError(null);
    setWaited(0);
    try {
      await ensureSignedIn();
      queued.current = { variant, stake };
      setSearching(true);
      const res = await joinQueue({ variant, stake });
      if (!res.waiting) goToGame(res.gameId);
      else {
        waitingSince.current = res.since;
        followTicket();
      }
    } catch (e) {
      queued.current = null;
      setSearching(false);
      setError(errorText(e));
    }
  };

  const playBot = async () => {
    await cancel();
    router.replace({ pathname: '/game/[variant]', params: { variant, opponent: 'medium' } });
  };

  return (
    <Screen sky="blue">
      <Stack.Screen options={{ title: tr('lobby.title') }} />
      <Label>{tr('lobby.game')}</Label>
      <View style={styles.games}>
        {VARIANTS.map((v) => (
          <Chip key={v.id} label={v.title} on={v.id === variant} disabled={searching} onPress={() => setVariant(v.id)} />
        ))}
      </View>

      {/* Seeds circling a pit: they speed up while we look for an opponent. */}
      <View style={styles.stage}>
        <Orbit fast={searching} />
        <Text style={[styles.headline, { color: t.text }]} accessibilityLiveRegion="polite">
          {searching ? tr('lobby.looking', { n: Math.floor(waited / 1000) }) : variantInfo(variant).title}
        </Text>
      </View>

      {!searching && <StakeNote stake={stake} onChange={setStake} />}
      {searching ? (
        <>
          {waited >= settings.botOfferSeconds * 1000 && <Btn tone="gold" size="lg" icon="play" label={tr('lobby.playBot')} onPress={playBot} />}
          <Btn tone="ghost" size="md" label={tr('lobby.cancel')} onPress={cancel} />
        </>
      ) : (
        <Btn tone="gold" size="xl" icon="search" label={tr('lobby.find')} disabled={short} onPress={find} />
      )}

      {error && <Text style={[styles.error, { color: t.danger }]}>{error}</Text>}
      {usingEmulators && <Text style={[styles.hint, { color: t.muted }]}>{tr('lobby.dev')}</Text>}
    </Screen>
  );
}

/** Four seeds orbiting a carved pit. */
function Orbit({ fast }: { fast: boolean }) {
  const turn = useSharedValue(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    cancelAnimation(turn);
    turn.value = 0;
    if (reduce) return;
    turn.value = withRepeat(withTiming(360, { duration: fast ? 2400 : 14000, easing: Easing.linear }), -1);
    return () => cancelAnimation(turn);
  }, [fast, reduce, turn]);
  const anim = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  return (
    <View style={styles.orbit} accessible={false}>
      <Animated.View style={[StyleSheet.absoluteFill, anim]}>
        <View style={[styles.seed, { left: 83, top: 0 }]} />
        <View style={[styles.seed, { left: 83, bottom: 0 }]} />
        <View style={[styles.seed, { top: 83, left: 0 }]} />
        <View style={[styles.seed, { top: 83, right: 0 }]} />
      </Animated.View>
      <View style={styles.pit}>
        <Icon name="globe" size={52} color="#5EA8FF" stroke={1.8} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  games: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stage: { alignItems: 'center', gap: 12, paddingVertical: 12 },
  orbit: { width: 182, height: 182, alignItems: 'center', justifyContent: 'center' },
  seed: { position: 'absolute', width: 16, height: 16, borderRadius: 8, backgroundColor: '#EBD9A8', borderBottomWidth: 3, borderColor: '#8E713E' },
  pit: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: '#2A170B',
    borderWidth: 7,
    borderColor: '#7A4519',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headline: { fontFamily: fonts.display, fontSize: 22, textAlign: 'center' },
  error: { fontFamily: fonts.black, textAlign: 'center' },
  hint: { fontFamily: fonts.bold, fontSize: 12, textAlign: 'center' },
});
