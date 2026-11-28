import type { Ticket, VariantId } from '@bao/engine';
import { router, Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StakeNote, useStake } from '@/components/Stake';
import { VARIANTS } from '@/game/variants';
import { useT } from '@/i18n';
import { track } from '@/monitoring/analytics';
import { errorText, joinQueue, leaveQueue, watchTicket } from '@/online/api';
import { ensureSignedIn, usingEmulators } from '@/online/firebase';
import { useTheme } from '@/theme';

/** After this long without an opponent, offer a game against the computer. */
const BOT_OFFER_MS = 30_000;

export default function OnlineLobby() {
  const t = useTheme();
  const tr = useT();
  const [variant, setVariant] = useState<VariantId>(VARIANTS[0]!.id);
  const [searching, setSearching] = useState(false);
  const [waited, setWaited] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const { short } = useStake();
  const queued = useRef<VariantId | null>(null);
  // Only follow tickets written for this search, not leftovers from an old match.
  const waitingSince = useRef<number | null>(null);
  const latestTicket = useRef<Ticket | null>(null);

  const followTicket = () => {
    const ticket = latestTicket.current;
    if (ticket?.gameId && waitingSince.current !== null && ticket.since >= waitingSince.current) goToGame(ticket.gameId);
  };

  const goToGame = (gameId: string) => {
    track('online matched', { variant, waitedSeconds: Math.floor(waited / 1000) });
    queued.current = null;
    waitingSince.current = null;
    setSearching(false);
    router.replace({ pathname: '/online/[gameId]', params: { gameId } });
  };

  const cancel = async () => {
    const v = queued.current;
    queued.current = null;
    waitingSince.current = null;
    setSearching(false);
    if (v) await leaveQueue({ variant: v }).catch(() => {});
  };

  // Leave the queue if the screen closes while searching.
  useEffect(
    () => () => {
      if (queued.current) leaveQueue({ variant: queued.current }).catch(() => {});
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
      queued.current = variant;
      setSearching(true);
      const res = await joinQueue({ variant });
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
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: tr('lobby.title') }} />
      <Text style={[styles.label, { color: t.muted }]}>{tr('lobby.game')}</Text>
      <View style={styles.chips}>
        {VARIANTS.map((v) => {
          const on = v.id === variant;
          return (
            <Pressable
              key={v.id}
              disabled={searching}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, disabled: searching }}
              onPress={() => setVariant(v.id)}
              style={[styles.chip, { borderColor: t.accent, backgroundColor: on ? t.accent : t.card, opacity: searching && !on ? 0.5 : 1 }]}
            >
              <Text style={{ color: on ? '#fff' : t.accent, fontWeight: '700' }}>{v.title}</Text>
            </Pressable>
          );
        })}
      </View>

      {!searching && <StakeNote />}
      {searching ? (
        <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
          <ActivityIndicator color={t.accent} />
          <Text style={[styles.waiting, { color: t.text }]}>{tr('lobby.looking', { n: Math.floor(waited / 1000) })}</Text>
          {waited >= BOT_OFFER_MS && (
            <Pressable accessibilityRole="button" onPress={playBot} style={[styles.primary, { backgroundColor: t.accent }]}>
              <Text style={styles.primaryText}>{tr('lobby.playBot')}</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" onPress={cancel} style={styles.secondary}>
            <Text style={{ color: t.accent, fontWeight: '700' }}>{tr('lobby.cancel')}</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          disabled={short}
          accessibilityState={{ disabled: short }}
          onPress={find}
          style={[styles.primary, { backgroundColor: t.accent, opacity: short ? 0.45 : 1 }]}
        >
          <Text style={styles.primaryText}>{tr('lobby.find')}</Text>
        </Pressable>
      )}

      {error && <Text style={{ color: t.capture, textAlign: 'center' }}>{error}</Text>}
      {usingEmulators && (
        <Text style={[styles.hint, { color: t.muted }]}>{tr('lobby.dev')}</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' },
  label: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 2, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10, minHeight: 44, justifyContent: 'center' },
  card: { borderWidth: 2, borderRadius: 16, padding: 20, alignItems: 'center', gap: 12 },
  waiting: { fontSize: 16, fontWeight: '700' },
  primary: { borderRadius: 999, paddingVertical: 14, paddingHorizontal: 20, alignItems: 'center', minHeight: 48 },
  primaryText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  secondary: { padding: 10, minHeight: 44, justifyContent: 'center' },
  hint: { fontSize: 12, textAlign: 'center' },
});
