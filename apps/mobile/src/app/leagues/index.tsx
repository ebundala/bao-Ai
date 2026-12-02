import { League, leaguePool, VariantId } from '@bao/engine';
import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Coin } from '@/components/Coin';
import { useStake } from '@/components/Stake';
import { VARIANTS, variantInfo } from '@/game/variants';
import { StringKey, useT } from '@/i18n';
import { useAccount } from '@/online/account';
import { createLeague, errorText, joinLeague, watchMyLeagues } from '@/online/api';
import { ensureSignedIn } from '@/online/firebase';
import { fonts, useTheme } from '@/theme';
import { Body, Btn, Chip, codeField, field, Heading, Icon, Label, Panel, Screen } from '@/ui';

/** Leagues: join one by code, create one, and the leagues you're in. */
export default function LeaguesScreen() {
  const t = useTheme();
  const tr = useT();
  const { uid, settings } = useAccount();
  const { coins } = useStake();
  const [mine, setMine] = useState<League[]>([]);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [variant, setVariant] = useState<VariantId>(VARIANTS[0]!.id);
  // Fees and lengths are remote settings: fall back to one that exists if they change.
  const pick = (list: number[], wanted: number) => (list.includes(wanted) ? wanted : list[Math.min(1, list.length - 1)]!);
  const [feePicked, setFee] = useState<number>(() => pick(settings.leagueFees, settings.leagueFees[1] ?? 0));
  const [daysPicked, setDays] = useState<number>(() => pick(settings.leagueDays, settings.leagueDays[1] ?? 0));
  const fee = pick(settings.leagueFees, feePicked);
  const days = pick(settings.leagueDays, daysPicked);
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
  const joinOff = busy || code.trim().length < 6;
  const createOff = busy || short || name.trim().length < 2;

  return (
    <Screen sky="red" scrollProps={{ keyboardShouldPersistTaps: 'handled' }}>
      <Stack.Screen options={{ title: tr('league.title') }} />
      {error && <Text style={[styles.error, { color: t.danger }]}>{error}</Text>}

      <View style={styles.rules}>
        <Icon name="trophy" size={32} color={t.accent} />
        <Body style={styles.rulesText}>{tr('league.rules', { win: settings.leaguePointsWin, draw: settings.leaguePointsDraw })}</Body>
      </View>

      <Label style={{ marginTop: 4 }}>{tr('league.mine')}</Label>
      {mine.length === 0 ? (
        <Body muted>{tr('league.none')}</Body>
      ) : (
        mine.map((l) => {
          const running = l.status === 'running';
          return (
            <Pressable
              key={l.id}
              accessibilityRole="link"
              onPress={() => router.push({ pathname: '/leagues/[id]', params: { id: l.id } })}
              style={({ pressed }) => [styles.league, running ? styles.leagueOn : null, { opacity: pressed ? 0.85 : 1 }]}
            >
              <View style={styles.flex}>
                <Text style={[styles.leagueName, { color: t.text }]}>{l.name}</Text>
                <Body muted>
                  {variantInfo(l.variant).title} · {tr('league.players', { n: l.players.length })}
                </Body>
                <View style={[styles.status, { backgroundColor: STATUS_COLOR[l.status] ?? '#4B2C78' }]}>
                  <Text style={styles.statusText}>{tr(`league.status.${l.status}` as StringKey)}</Text>
                </View>
              </View>
              <View style={styles.pool}>
                <Coin size={20} spin={false} />
                <Text style={[styles.poolText, { color: t.accent }]}>{leaguePool(l)}</Text>
              </View>
            </Pressable>
          );
        })
      )}

      <Panel border="#C9461F">
        <Heading>{tr('league.create')}</Heading>
        <Label>{tr('league.name')}</Label>
        <TextInput
          value={name}
          onChangeText={setName}
          maxLength={30}
          placeholder={tr('league.namePlaceholder')}
          placeholderTextColor={t.muted}
          accessibilityLabel={tr('league.name')}
          style={field}
        />
        <Label>{tr('league.game')}</Label>
        <View style={styles.chips}>
          {VARIANTS.map((v) => (
            <Chip key={v.id} label={v.title} on={v.id === variant} onPress={() => setVariant(v.id)} />
          ))}
        </View>
        <Label>{tr('league.fee')}</Label>
        <View style={styles.chips}>
          {settings.leagueFees.map((f) => (
            <Chip key={f} fill label={String(f)} on={f === fee} onPress={() => setFee(f)} />
          ))}
        </View>
        <Label>{tr('league.length')}</Label>
        <View style={styles.chips}>
          {settings.leagueDays.map((d) => (
            <Chip key={d} fill label={tr('league.days', { n: d })} on={d === days} onPress={() => setDays(d)} />
          ))}
        </View>
        <Btn
          tone="red"
          size="lg"
          label={tr('league.createBtn', { fee })}
          disabled={createOff}
          onPress={() => run(async () => (await createLeague({ name, variant, fee, days })).leagueId)}
        />
        {short && <Text style={[styles.error, { color: t.danger }]}>{tr('online.youHave', { n: coins ?? 0 })}</Text>}
      </Panel>

      <Panel>
        <Heading>{tr('league.join')}</Heading>
        <TextInput
          value={code}
          onChangeText={(v) => setCode(v.toUpperCase())}
          placeholder="ABC123"
          placeholderTextColor={t.muted}
          autoCapitalize="characters"
          maxLength={7}
          accessibilityLabel={tr('league.codeLabel')}
          style={codeField}
        />
        <Btn
          tone="plum"
          size="lg"
          label={tr('league.joinBtn')}
          disabled={joinOff}
          onPress={() => run(async () => (await joinLeague({ code })).leagueId)}
        />
        <Body muted>{tr('online.youHave', { n: coins ?? 0 })}</Body>
      </Panel>
    </Screen>
  );
}

const STATUS_COLOR: Record<string, string> = { open: '#FFC93C', running: '#3BD16F', finished: '#B6ACCB', cancelled: '#B6ACCB' };

const styles = StyleSheet.create({
  error: { fontFamily: fonts.black },
  rules: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    padding: 14,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#6E200B',
    backgroundColor: 'rgba(228,87,46,0.18)',
  },
  rulesText: { flex: 1, fontSize: 13, lineHeight: 19, color: '#FFE0D6' },
  flex: { flex: 1, gap: 3 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  league: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 20,
    borderWidth: 2,
    borderBottomWidth: 6,
    borderColor: '#3A2260',
    borderBottomColor: '#33205C',
    backgroundColor: '#1F1239',
  },
  leagueOn: { borderColor: '#FFC93C', backgroundColor: '#2E1A52' },
  leagueName: { fontSize: 19, fontFamily: fonts.display },
  status: { alignSelf: 'flex-start', marginTop: 2, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  statusText: { fontFamily: fonts.black, fontSize: 11, color: '#1B1238' },
  pool: { alignItems: 'center', gap: 2, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, backgroundColor: 'rgba(13,8,32,0.6)' },
  poolText: { fontSize: 20, fontFamily: fonts.display },
});
