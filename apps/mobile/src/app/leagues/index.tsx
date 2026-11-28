import { League, LEAGUE_DAYS, LEAGUE_FEES, leaguePool, VariantId } from '@bao/engine';
import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Coin } from '@/components/Coin';
import { useStake } from '@/components/Stake';
import { VARIANTS, variantInfo } from '@/game/variants';
import { StringKey, useT } from '@/i18n';
import { useAccount } from '@/online/account';
import { createLeague, errorText, joinLeague, watchMyLeagues } from '@/online/api';
import { ensureSignedIn } from '@/online/firebase';
import { useTheme } from '@/theme';

/** Leagues: join one by code, create one, and the leagues you're in. */
export default function LeaguesScreen() {
  const t = useTheme();
  const tr = useT();
  const { uid } = useAccount();
  const { coins } = useStake();
  const [mine, setMine] = useState<League[]>([]);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [variant, setVariant] = useState<VariantId>(VARIANTS[0]!.id);
  const [fee, setFee] = useState<number>(LEAGUE_FEES[1]);
  const [days, setDays] = useState<number>(LEAGUE_DAYS[1]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => (uid ? watchMyLeagues(uid, setMine, (e) => setError(errorText(e))) : undefined), [uid]);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setError(null);
    try {
      await ensureSignedIn();
      router.push({ pathname: '/leagues/[id]', params: { id: await fn() } });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const short = coins !== null && coins < fee;
  const chip = (on: boolean) => [styles.chip, { borderColor: t.accent, backgroundColor: on ? t.accent : t.card }];
  const chipText = (on: boolean) => ({ color: on ? '#fff' : t.accent, fontWeight: '700' as const });

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: tr('league.title') }} />
      {error && <Text style={{ color: t.capture, fontWeight: '700' }}>{error}</Text>}

      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={[styles.heading, { color: t.text }]}>{tr('league.join')}</Text>
        <View style={styles.row}>
          <TextInput
            value={code}
            onChangeText={(v) => setCode(v.toUpperCase())}
            placeholder="ABC123"
            placeholderTextColor={t.muted}
            autoCapitalize="characters"
            maxLength={7}
            accessibilityLabel={tr('league.codeLabel')}
            style={[styles.input, styles.codeInput, { color: t.text, borderColor: t.border, backgroundColor: t.bg }]}
          />
          <Pressable
            accessibilityRole="button"
            disabled={busy || code.trim().length < 6}
            onPress={() => run(async () => (await joinLeague({ code })).leagueId)}
            style={[styles.primary, styles.flex, { backgroundColor: t.accent, opacity: busy || code.trim().length < 6 ? 0.5 : 1 }]}
          >
            <Text style={styles.primaryText}>{tr('league.joinBtn')}</Text>
          </Pressable>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={[styles.heading, { color: t.text }]}>{tr('league.create')}</Text>
        <Text style={[styles.label, { color: t.muted }]}>{tr('league.name')}</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          maxLength={30}
          placeholder={tr('league.namePlaceholder')}
          placeholderTextColor={t.muted}
          style={[styles.input, { color: t.text, borderColor: t.border, backgroundColor: t.bg }]}
        />
        <Text style={[styles.label, { color: t.muted }]}>{tr('league.game')}</Text>
        <View style={styles.chips}>
          {VARIANTS.map((v) => (
            <Pressable key={v.id} accessibilityRole="radio" accessibilityState={{ checked: v.id === variant }} onPress={() => setVariant(v.id)} style={chip(v.id === variant)}>
              <Text style={chipText(v.id === variant)}>{v.title}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={[styles.label, { color: t.muted }]}>{tr('league.fee')}</Text>
        <View style={styles.chips}>
          {LEAGUE_FEES.map((f) => (
            <Pressable key={f} accessibilityRole="radio" accessibilityState={{ checked: f === fee }} onPress={() => setFee(f)} style={[chip(f === fee), styles.feeChip]}>
              <Coin size={16} spin={false} />
              <Text style={chipText(f === fee)}>{f}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={[styles.label, { color: t.muted }]}>{tr('league.length')}</Text>
        <View style={styles.chips}>
          {LEAGUE_DAYS.map((d) => (
            <Pressable key={d} accessibilityRole="radio" accessibilityState={{ checked: d === days }} onPress={() => setDays(d)} style={chip(d === days)}>
              <Text style={chipText(d === days)}>{tr('league.days', { n: d })}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={{ color: t.muted }}>{tr('league.rules')}</Text>
        <Pressable
          accessibilityRole="button"
          disabled={busy || short || name.trim().length < 2}
          onPress={() => run(async () => (await createLeague({ name, variant, fee, days })).leagueId)}
          style={[styles.primary, { backgroundColor: t.accent, opacity: busy || short || name.trim().length < 2 ? 0.5 : 1 }]}
        >
          <Text style={styles.primaryText}>{tr('league.createBtn', { fee })}</Text>
        </Pressable>
        {short && <Text style={{ color: t.capture, fontWeight: '700' }}>{tr('online.youHave', { n: coins ?? 0 })}</Text>}
      </View>

      <Text style={[styles.section, { color: t.muted }]}>{tr('league.mine')}</Text>
      {mine.length === 0 ? (
        <Text style={{ color: t.muted }}>{tr('league.none')}</Text>
      ) : (
        mine.map((l) => (
          <Pressable
            key={l.id}
            accessibilityRole="link"
            onPress={() => router.push({ pathname: '/leagues/[id]', params: { id: l.id } })}
            style={({ pressed }) => [styles.card, styles.leagueRow, { backgroundColor: t.card, borderColor: l.status === 'running' ? t.accent : t.border, opacity: pressed ? 0.8 : 1 }]}
          >
            <View style={styles.flex}>
              <Text style={[styles.leagueName, { color: t.text }]}>{l.name}</Text>
              <Text style={{ color: t.muted }}>
                {variantInfo(l.variant).title} · {tr('league.players', { n: l.players.length })} · {tr(`league.status.${l.status}` as StringKey)}
              </Text>
            </View>
            <View style={styles.pool}>
              <Coin size={18} spin={false} />
              <Text style={[styles.poolText, { color: t.text }]}>{leaguePool(l)}</Text>
            </View>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' },
  card: { borderWidth: 2, borderRadius: 16, padding: 16, gap: 10 },
  heading: { fontSize: 18, fontWeight: '800' },
  label: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  section: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 6 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  flex: { flex: 1 },
  input: { borderWidth: 2, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, minHeight: 48 },
  codeInput: { width: 130, fontWeight: '800', letterSpacing: 2, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 2, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, minHeight: 44, justifyContent: 'center' },
  feeChip: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  primary: { borderRadius: 999, paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center', minHeight: 48, justifyContent: 'center' },
  primaryText: { color: '#fff', fontWeight: '800', fontSize: 15, textAlign: 'center' },
  leagueRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  leagueName: { fontSize: 17, fontWeight: '800' },
  pool: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  poolText: { fontSize: 17, fontWeight: '900', fontVariant: ['tabular-nums'] },
});
