import {
  League,
  LEAGUE_MIN_PLAYERS,
  LeagueFixture,
  leaguePool,
  leaguePrizeTable,
  leagueStandings,
} from '@bao/engine';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Coin } from '@/components/Coin';
import { variantInfo } from '@/game/variants';
import { StringKey, useT } from '@/i18n';
import { useAccount } from '@/online/account';
import { challengeFixture, errorText, leaveLeague, startLeague, watchLeague } from '@/online/api';
import { shareText } from '@/online/share';
import { ensureSignedIn } from '@/online/firebase';
import { useTheme } from '@/theme';

/** "2d 5h", "5h 12m" or "12m" until a time. */
function timeLeft(until: number, now: number): string {
  const m = Math.max(0, Math.floor((until - now) / 60_000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m % 60}m` : `${m}m`;
}

/** One league: who's in, the table, your matches and the prizes. */
export default function LeagueScreen() {
  const t = useTheme();
  const tr = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid } = useAccount();
  const [league, setLeague] = useState<League | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // The match we challenged for here: when the opponent joins, go straight to the game.
  const [waitingFor, setWaitingFor] = useState<number | null>(null);

  useEffect(() => (id ? watchLeague(id, setLeague, (e) => setError(errorText(e))) : undefined), [id]);

  useEffect(() => {
    const f = waitingFor !== null ? league?.fixtures[waitingFor] : undefined;
    if (f?.gameId && !f.result) {
      setWaitingFor(null);
      router.push({ pathname: '/online/[gameId]', params: { gameId: f.gameId } });
    }
  }, [league, waitingFor]);

  if (league === undefined) {
    return (
      <View style={[styles.center, { backgroundColor: t.bg }]}>
        <ActivityIndicator color={t.accent} />
      </View>
    );
  }
  if (!league || !uid) {
    return (
      <View style={[styles.center, { backgroundColor: t.bg }]}>
        <Text style={{ color: t.capture }}>{error ?? tr('error.generic')}</Text>
      </View>
    );
  }

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await ensureSignedIn();
      await fn();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const pool = leaguePool(league);
  const prizes = leaguePrizeTable(pool);
  const host = league.host === uid;
  const table = leagueStandings(league);
  const name = (p: string) => (p === uid ? tr('game.you') : (league.names[p] ?? '?'));
  const mine = league.fixtures.map((f, i) => ({ f, i })).filter(({ f }) => f.a === uid || f.b === uid);
  const others = league.fixtures.map((f, i) => ({ f, i })).filter(({ f }) => f.a !== uid && f.b !== uid);
  const myPrize = league.prizes?.[uid] ?? 0;

  const play = (i: number) =>
    run(async () => {
      const res = await challengeFixture({ leagueId: league.id, fixture: i });
      if (res.join) router.push({ pathname: '/join/[code]', params: { code: res.code } });
      else setWaitingFor(i);
    });

  const resultFor = (f: LeagueFixture) => {
    if (f.result === 'draw') return tr('league.drew');
    const winner = f.result === 'a' ? f.a : f.b;
    return winner === uid ? tr('league.won') : tr('league.lost');
  };

  const matchAction = (f: LeagueFixture, i: number) => {
    if (f.result) return <Text style={[styles.result, { color: t.muted }]}>{resultFor(f)}</Text>;
    if (league.status !== 'running') return null;
    if (f.gameId) {
      return (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/online/[gameId]', params: { gameId: f.gameId! } })}
          style={[styles.small, { backgroundColor: t.south }]}
        >
          <Text style={styles.smallText}>{tr('league.resume')}</Text>
        </Pressable>
      );
    }
    if (waitingFor === i) {
      const opp = f.a === uid ? f.b : f.a;
      return <Text style={[styles.result, { color: t.muted }]}>{tr('league.waiting', { name: name(opp) })}</Text>;
    }
    // An invite already waiting (theirs, or ours from before): pressing works out which.
    return (
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => play(i)} style={[styles.small, { backgroundColor: t.accent, opacity: busy ? 0.6 : 1 }]}>
        <Text style={styles.smallText}>{tr(f.inviteCode ? 'league.joinMatch' : 'league.play')}</Text>
      </Pressable>
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: league.name }} />

      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.accent }]}>
        <Text style={[styles.title, { color: t.text }]}>{league.name}</Text>
        <Text style={{ color: t.muted, fontWeight: '700' }}>
          {variantInfo(league.variant).title} · {tr(`league.status.${league.status}` as StringKey)}
          {league.status === 'running' && league.endsAt ? ` · ${tr('league.endsIn', { t: timeLeft(league.endsAt, Date.now()) })}` : ''}
        </Text>
        <View style={styles.poolRow}>
          <Coin size={30} />
          <View>
            <Text style={[styles.poolText, { color: t.text }]}>{tr('league.pool', { n: pool })}</Text>
            <Text style={{ color: t.muted }}>{tr('league.prizes', { a: prizes[0]!, b: prizes[1]!, c: prizes[2]! })}</Text>
          </View>
        </View>
        {league.status === 'finished' && myPrize > 0 && (
          <Text style={[styles.prizeWon, { color: t.south }]}>{tr('league.prizeWon', { n: myPrize })}</Text>
        )}
      </View>

      {error && <Text style={{ color: t.capture, fontWeight: '700' }}>{error}</Text>}

      {league.status === 'open' && (
        <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
          <Text style={[styles.label, { color: t.muted }]}>{tr('league.codeLabel')}</Text>
          <Text selectable style={[styles.code, { color: t.text }]} accessibilityLabel={league.code.split('').join(' ')}>
            {league.code}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={async () => {
              const how = await shareText(tr('league.shareMessage', { name: league.name, fee: league.fee, code: league.code })).catch(() => null);
              setNote(how === 'copied' ? tr('friends.copied') : null);
            }}
            style={[styles.primary, { backgroundColor: t.accent }]}
          >
            <Text style={styles.primaryText}>{tr('league.share')}</Text>
          </Pressable>
          {note && <Text style={{ color: t.muted }}>{note}</Text>}
          <Text style={[styles.label, { color: t.muted }]}>{tr('league.players', { n: league.players.length })}</Text>
          {league.players.map((p) => (
            <Text key={p} style={{ color: t.text, fontWeight: '700' }}>
              • {name(p)}
              {p === league.host ? ' ★' : ''}
            </Text>
          ))}
          {host ? (
            <>
              {league.players.length < LEAGUE_MIN_PLAYERS && (
                <Text style={{ color: t.muted }}>{tr('league.needPlayers', { n: LEAGUE_MIN_PLAYERS })}</Text>
              )}
              <Pressable
                accessibilityRole="button"
                disabled={busy || league.players.length < LEAGUE_MIN_PLAYERS}
                onPress={() => run(() => startLeague({ leagueId: league.id }))}
                style={[styles.primary, { backgroundColor: t.south, opacity: busy || league.players.length < LEAGUE_MIN_PLAYERS ? 0.5 : 1 }]}
              >
                <Text style={styles.primaryText}>{tr('league.start')}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => run(() => leaveLeague({ leagueId: league.id }))} style={styles.secondary}>
                <Text style={{ color: t.capture, fontWeight: '700' }}>{tr('league.cancel')}</Text>
              </Pressable>
            </>
          ) : (
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => run(async () => {
                await leaveLeague({ leagueId: league.id });
                router.back();
              })}
              style={styles.secondary}
            >
              <Text style={{ color: t.capture, fontWeight: '700' }}>{tr('league.leave')}</Text>
            </Pressable>
          )}
          <Text style={{ color: t.muted }}>{tr('league.rules')}</Text>
        </View>
      )}

      {(league.status === 'running' || league.status === 'finished') && (
        <>
          <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
            <Text style={[styles.heading, { color: t.text }]}>{tr('league.table')}</Text>
            <View style={[styles.tr, styles.th]}>
              <Text style={[styles.pos, { color: t.muted }]}>#</Text>
              <Text style={[styles.who, { color: t.muted }]} />
              {(['colP', 'colW', 'colD', 'colL'] as const).map((k) => (
                <Text key={k} style={[styles.num, { color: t.muted }]}>
                  {tr(`league.${k}`)}
                </Text>
              ))}
              <Text style={[styles.pts, { color: t.muted }]}>{tr('league.colPts')}</Text>
            </View>
            {table.map((r, i) => {
              const prize = league.status === 'finished' ? (league.prizes?.[r.uid] ?? 0) : i < 3 ? prizes[i]! : 0;
              return (
                <View key={r.uid} style={[styles.tr, r.uid === uid && { backgroundColor: t.bg, borderRadius: 8 }]}>
                  <Text style={[styles.pos, { color: t.text }]}>{i + 1}</Text>
                  <View style={styles.who}>
                    <Text numberOfLines={1} style={{ color: t.text, fontWeight: '800', flexShrink: 1 }}>
                      {name(r.uid)}
                    </Text>
                    {prize > 0 && (
                      <View style={styles.prize}>
                        <Coin size={12} spin={false} />
                        <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700' }}>{prize}</Text>
                      </View>
                    )}
                  </View>
                  {[r.played, r.won, r.drawn, r.lost].map((n, k) => (
                    <Text key={k} style={[styles.num, { color: t.text }]}>
                      {n}
                    </Text>
                  ))}
                  <Text style={[styles.pts, { color: t.text }]}>{r.points}</Text>
                </View>
              );
            })}
          </View>

          <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
            <Text style={[styles.heading, { color: t.text }]}>{tr('league.matches')}</Text>
            {mine.map(({ f, i }) => (
              <View key={i} style={styles.match}>
                <Text style={[styles.matchName, { color: t.text }]}>{tr('league.vs', { name: name(f.a === uid ? f.b : f.a) })}</Text>
                {matchAction(f, i)}
              </View>
            ))}
          </View>

          {others.length > 0 && (
            <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
              <Text style={[styles.heading, { color: t.text }]}>{tr('league.allMatches')}</Text>
              {others.map(({ f, i }) => (
                <View key={i} style={styles.match}>
                  <Text style={[styles.matchName, { color: t.text }]}>
                    {name(f.a)} – {name(f.b)}
                  </Text>
                  <Text style={[styles.result, { color: t.muted }]}>
                    {f.result === 'draw' ? tr('league.drew') : f.result ? `${name(f.result === 'a' ? f.a : f.b)} ✓` : f.gameId ? '…' : ''}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  page: { padding: 16, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' },
  card: { borderWidth: 2, borderRadius: 16, padding: 16, gap: 10 },
  title: { fontSize: 22, fontWeight: '900' },
  heading: { fontSize: 18, fontWeight: '800' },
  label: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  poolRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  poolText: { fontSize: 18, fontWeight: '900' },
  prizeWon: { fontSize: 17, fontWeight: '900' },
  code: { fontSize: 34, fontWeight: '900', letterSpacing: 6, textAlign: 'center' },
  primary: { borderRadius: 999, paddingVertical: 14, alignItems: 'center', minHeight: 48, justifyContent: 'center' },
  primaryText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  secondary: { padding: 10, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 4, gap: 4 },
  th: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#9996' },
  pos: { width: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  prize: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  num: { width: 26, textAlign: 'center', fontVariant: ['tabular-nums'] },
  pts: { width: 40, textAlign: 'right', fontWeight: '900', fontVariant: ['tabular-nums'] },
  match: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 44 },
  matchName: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
  result: { fontWeight: '700' },
  small: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10, minHeight: 40, justifyContent: 'center' },
  smallText: { color: '#fff', fontWeight: '800' },
});
