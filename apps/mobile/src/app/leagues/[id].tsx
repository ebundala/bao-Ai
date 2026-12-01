import {
  League,
  LeagueFixture,
  leaguePool,
  leaguePrizeTable,
  leagueTermsOf,
  leagueStandings,
} from '@bao/engine';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Coin } from '@/components/Coin';
import { variantInfo } from '@/game/variants';
import { StringKey, useT } from '@/i18n';
import { useAccount } from '@/online/account';
import { challengeFixture, errorText, leaveLeague, startLeague, watchLeague } from '@/online/api';
import { shareText } from '@/online/share';
import { ensureSignedIn } from '@/online/firebase';
import { fonts, useTheme } from '@/theme';
import { Body, Btn, Heading, Label, Panel, Screen } from '@/ui';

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
  const { uid, settings } = useAccount();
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
      <Screen sky="red" scroll={false}>
        <View style={styles.center}>
          <ActivityIndicator color={t.accent} />
        </View>
      </Screen>
    );
  }
  if (!league || !uid) {
    return (
      <Screen sky="red" scroll={false}>
        <View style={styles.center}>
          <Text style={[styles.error, { color: t.danger }]}>{error ?? tr('error.generic')}</Text>
        </View>
      </Screen>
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
  const terms = leagueTermsOf(league);
  const prizes = leaguePrizeTable(pool, terms.prizes);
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
    if (f.result) {
      const won = f.result !== 'draw' && (f.result === 'a' ? f.a : f.b) === uid;
      const tag = f.result === 'draw' ? '#4B2C78' : won ? '#3BD16F' : '#6E200B';
      return (
        <View style={[styles.tag, { backgroundColor: tag }]}>
          <Text style={[styles.tagText, { color: won ? '#0B3318' : '#FFF4E0' }]}>{resultFor(f)}</Text>
        </View>
      );
    }
    if (league.status !== 'running') return null;
    if (f.gameId) {
      return (
        <Btn size="sm" tone="plum" label={tr('league.resume')} onPress={() => router.push({ pathname: '/online/[gameId]', params: { gameId: f.gameId! } })} />
      );
    }
    if (waitingFor === i) {
      const opp = f.a === uid ? f.b : f.a;
      return <Text style={[styles.result, { color: t.muted }]}>{tr('league.waiting', { name: name(opp) })}</Text>;
    }
    // An invite already waiting (theirs, or ours from before): pressing works out which.
    return (
      <Btn
        size="sm"
        tone={f.inviteCode ? 'teal' : 'gold'}
        disabled={busy}
        label={tr(f.inviteCode ? 'league.joinMatch' : 'league.play')}
        onPress={() => play(i)}
      />
    );
  };

  return (
    <Screen sky="red">
      <Stack.Screen options={{ title: league.name }} />

      <Panel border={t.accent}>
        <Text style={[styles.title, { color: t.text }]}>{league.name}</Text>
        <Text style={[styles.meta, { color: t.muted }]}>
          {variantInfo(league.variant).title} · {tr(`league.status.${league.status}` as StringKey)}
          {league.status === 'running' && league.endsAt ? ` · ${tr('league.endsIn', { t: timeLeft(league.endsAt, Date.now()) })}` : ''}
        </Text>
        {/* The pot as three medals. */}
        <View style={styles.medals} accessible accessibilityLabel={`${tr('league.pool', { n: pool })}. ${tr('league.prizes', { a: prizes[0]!, b: prizes[1]!, c: prizes[2]! })}`}>
          {MEDALS.map((m, i) => (
            <View key={i} style={[styles.medal, { backgroundColor: m.face, borderColor: m.edge, borderBottomColor: m.lip }]}>
              <Text style={[styles.medalPlace, { color: m.ink }]}>{i + 1}</Text>
              <Text style={[styles.medalCoins, { color: m.ink }]}>{prizes[i]}</Text>
            </View>
          ))}
        </View>
        <View style={styles.poolRow}>
          <Coin size={22} />
          <Text style={[styles.poolText, { color: t.text }]}>{tr('league.pool', { n: pool })}</Text>
        </View>
        {league.status === 'finished' && myPrize > 0 && (
          <View style={styles.prizeWon}>
            <Text style={styles.prizeWonText}>{tr('league.prizeWon', { n: myPrize })}</Text>
          </View>
        )}
      </Panel>

      {error && <Text style={[styles.error, { color: t.danger }]}>{error}</Text>}

      {league.status === 'open' && (
        <Panel>
          <Label>{tr('league.codeLabel')}</Label>
          <Text selectable style={styles.code} accessibilityLabel={league.code.split('').join(' ')}>
            {league.code}
          </Text>
          <Btn
            tone="teal"
            size="lg"
            icon="share"
            label={tr('league.share')}
            onPress={async () => {
              const how = await shareText(tr('league.shareMessage', { name: league.name, fee: league.fee, code: league.code })).catch(() => null);
              setNote(how === 'copied' ? tr('friends.copied') : null);
            }}
          />
          {note && <Body style={{ color: t.teal }}>{note}</Body>}
          <Label>{tr('league.players', { n: league.players.length })}</Label>
          {league.players.map((p) => (
            <Body key={p}>
              • {name(p)}
              {p === league.host ? ' ★' : ''}
            </Body>
          ))}
          {host ? (
            <>
              {league.players.length < settings.leagueMinPlayers && (
                <Body muted>{tr('league.needPlayers', { n: settings.leagueMinPlayers })}</Body>
              )}
              <Btn
                tone="gold"
                size="lg"
                label={tr('league.start')}
                disabled={busy || league.players.length < settings.leagueMinPlayers}
                onPress={() => run(() => startLeague({ leagueId: league.id }))}
              />
              <Btn tone="ghost" label={tr('league.cancel')} disabled={busy} onPress={() => run(() => leaveLeague({ leagueId: league.id }))} />
            </>
          ) : (
            <Btn
              tone="ghost"
              label={tr('league.leave')}
              disabled={busy}
              onPress={() => run(async () => {
                await leaveLeague({ leagueId: league.id });
                router.back();
              })}
            />
          )}
          <Body muted>{tr('league.rules', { win: terms.points.win, draw: terms.points.draw })}</Body>
        </Panel>
      )}

      {(league.status === 'running' || league.status === 'finished') && (
        <>
          <Panel>
            <Heading>{tr('league.table')}</Heading>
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
                <View key={r.uid} style={[styles.tr, r.uid === uid && styles.meRow]}>
                  <Text style={[styles.pos, { color: i < 3 ? MEDALS[i]!.face : t.muted }]}>{i + 1}</Text>
                  <View style={styles.who}>
                    <Text numberOfLines={1} style={[styles.whoText, { color: t.text }]}>
                      {name(r.uid)}
                    </Text>
                    {prize > 0 && (
                      <View style={styles.prize}>
                        <Coin size={12} spin={false} />
                        <Text style={[styles.prizeText, { color: t.accent }]}>{prize}</Text>
                      </View>
                    )}
                  </View>
                  {[r.played, r.won, r.drawn, r.lost].map((n, k) => (
                    <Text key={k} style={[styles.num, { color: t.text }]}>
                      {n}
                    </Text>
                  ))}
                  <Text style={[styles.pts, { color: t.accent }]}>{r.points}</Text>
                </View>
              );
            })}
          </Panel>

          <Panel>
            <Heading>{tr('league.matches')}</Heading>
            {mine.map(({ f, i }) => (
              <View key={i} style={styles.match}>
                <Text style={[styles.matchName, { color: t.text }]}>{tr('league.vs', { name: name(f.a === uid ? f.b : f.a) })}</Text>
                {matchAction(f, i)}
              </View>
            ))}
          </Panel>

          {others.length > 0 && (
            <Panel>
              <Heading>{tr('league.allMatches')}</Heading>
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
            </Panel>
          )}
        </>
      )}
    </Screen>
  );
}

/** Gold, silver and bronze. */
const MEDALS = [
  { face: '#FFC93C', edge: '#5A2E00', lip: '#A35A00', ink: '#4A2300' },
  { face: '#DCD5EA', edge: '#3A2E5C', lip: '#5A4A80', ink: '#2A1846' },
  { face: '#D98A52', edge: '#4A2509', lip: '#6E3A12', ink: '#2A1004' },
];

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  error: { fontFamily: fonts.black, textAlign: 'center' },
  title: { fontSize: 26, fontFamily: fonts.display },
  meta: { fontFamily: fonts.black, fontSize: 13 },
  medals: { flexDirection: 'row', gap: 8 },
  medal: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 18, borderWidth: 2, borderBottomWidth: 6 },
  medalPlace: { fontFamily: fonts.black, fontSize: 12 },
  medalCoins: { fontFamily: fonts.display, fontSize: 24 },
  poolRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  poolText: { fontSize: 16, fontFamily: fonts.black },
  prizeWon: { padding: 12, borderRadius: 16, backgroundColor: '#FFC93C', borderWidth: 3, borderColor: '#5A2E00' },
  prizeWonText: { fontFamily: fonts.display, fontSize: 22, color: '#4A2300', textAlign: 'center' },
  code: { fontSize: 34, fontFamily: fonts.display, letterSpacing: 6, textAlign: 'center', color: '#FFC93C' },
  tr: { flexDirection: 'row', alignItems: 'center', minHeight: 40, paddingHorizontal: 6, gap: 4, borderRadius: 12 },
  th: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#4B2C78', borderRadius: 0 },
  meRow: { backgroundColor: 'rgba(255,201,60,0.16)' },
  pos: { width: 22, fontFamily: fonts.display, fontSize: 16 },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  whoText: { fontFamily: fonts.black, fontSize: 14, flexShrink: 1 },
  prize: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  prizeText: { fontSize: 12, fontFamily: fonts.black },
  num: { width: 26, textAlign: 'center', fontFamily: fonts.display, fontSize: 15 },
  pts: { width: 40, textAlign: 'right', fontFamily: fonts.display, fontSize: 16 },
  match: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 52 },
  matchName: { fontSize: 15, fontFamily: fonts.black, flexShrink: 1 },
  result: { fontFamily: fonts.black, fontSize: 13 },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  tagText: { fontFamily: fonts.black, fontSize: 12 },
});
