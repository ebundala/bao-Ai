import { type Sponsor, type VariantId } from '@bao/engine';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { VARIANTS, variantInfo } from '@/game/variants';
import { useT } from '@/i18n';
import { track } from '@/monitoring/analytics';
import { cancelInvite, challengeFriend, createInvite, errorText, findPlayers, watchInvite } from '@/online/api';
import { ensureSignedIn } from '@/online/firebase';
import { registerForPush } from '@/online/push';
import { shareInvite } from '@/online/share';
import { fonts, useTheme } from '@/theme';
import { Body, Btn, Chip, codeField, field, Heading, Panel, Screen } from '@/ui';
import { SponsorPicker, StakeNote, useTable } from '@/components/Stake';
import { useSettings } from '@/online/account';

export default function FriendsScreen() {
  const t = useTheme();
  const tr = useT();
  // A challenge from the profile screen arrives with its invite already created.
  const params = useLocalSearchParams<{ code?: string; variant?: string }>();
  const [variant, setVariant] = useState<VariantId>(
    VARIANTS.find((v) => v.id === params.variant)?.id ?? VARIANTS[0]!.id,
  );
  const [code, setCode] = useState<string | null>(params.code ?? null);
  // Each player's stake for the game (the friend pays it on joining).
  const [picked, setStake] = useState(useSettings().stakeTables[0]!);
  const stake = useTable(picked);
  const [sponsor, setSponsor] = useState<Sponsor>('each');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shared, setShared] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  // Find a player to challenge directly (by name, email or player id; their privacy decides).
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<{ uid: string; name: string; friend: boolean }[] | null>(null);
  const [searching, setSearching] = useState(false);
  const joined = useRef(false);

  // Wait for the friend to join, then go straight to the game.
  useEffect(() => {
    if (!code) return;
    return watchInvite(
      code,
      (invite) => {
        if (invite?.gameId && !joined.current) {
          joined.current = true;
          router.replace({ pathname: '/online/[gameId]', params: { gameId: invite.gameId, variant: invite.variant } });
        }
        // The friend turned it down: say so instead of waiting forever.
        if (invite?.declinedAt) {
          setCode(null);
          setError(tr('friends.declined', { name: invite.guestName || tr('inbox.aFriend') }));
        }
      },
      (e) => setError(errorText(e)),
    );
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      await ensureSignedIn();
      const res = await createInvite({ variant, stake, sponsor });
      setCode(res.code);
      track('invite created', { variant, stake, sponsor });
      registerForPush();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const find = async () => {
    setSearching(true);
    setError(null);
    try {
      await ensureSignedIn();
      setFound((await findPlayers({ query: search })).players);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSearching(false);
    }
  };

  // Challenge someone found: same game, table and who-pays as an invite; they get a push and see it in their bell.
  const challenge = async (uid: string, name: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await challengeFriend({ uid, variant, stake, sponsor });
      setCode(res.code);
      setShared(tr('friends.challengeSent', { name }));
      setFound(null);
      track('invite created', { variant, stake, sponsor, direct: true });
      registerForPush();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    if (!code) return;
    const how = await shareInvite(code, variantInfo(variant).title).catch(() => null);
    setShared(how === 'copied' ? tr('friends.copied') : null);
  };

  const cancel = async () => {
    if (code) await cancelInvite({ code }).catch(() => {});
    setCode(null);
    setShared(null);
  };

  const join = () => {
    const c = typed.toUpperCase().replace(/[\s-]/g, '');
    if (c.length !== 6) {
      setError(tr('friends.badCode'));
      return;
    }
    router.push({ pathname: '/join/[code]', params: { code: c } });
  };

  return (
    <Screen sky="teal" scrollProps={{ keyboardShouldPersistTaps: 'handled' }}>
      <Stack.Screen options={{ title: tr('friends.title') }} />

      <Panel border="#2EC4B6">
        <Heading>{tr('friends.invite')}</Heading>
        {code ? (
          <>
            <Body muted>{tr('friends.sendCode')}</Body>
            <View
              style={styles.tiles}
              accessible
              accessibilityLabel={`${tr('friends.codeLabel')} ${code.split('').join(' ')}`}
            >
              {code.split('').map((ch, i) => (
                <View key={i} style={styles.tile}>
                  <Text style={styles.tileText}>{ch}</Text>
                </View>
              ))}
            </View>
            <Btn tone="teal" size="lg" icon="share" label={tr('friends.share')} onPress={share} />
            {shared && <Body style={{ color: t.teal, textAlign: 'center' }}>{shared}</Body>}
            <View style={styles.waiting}>
              <ActivityIndicator color={t.teal} />
              <Body>{tr('friends.waiting')}</Body>
            </View>
            {/* No need to stay: the bell (and a push) says when they join or can't play. */}
            <Body muted style={{ textAlign: 'center' }}>{tr('friends.canLeave')}</Body>
            <Btn tone="ghost" label={tr('friends.cancel')} onPress={cancel} />
          </>
        ) : (
          <>
            <View style={styles.chips}>
              {VARIANTS.map((v) => (
                <Chip key={v.id} label={v.title} on={v.id === variant} onPress={() => setVariant(v.id)} />
              ))}
            </View>
            <SponsorPicker stake={stake} sponsor={sponsor} onChange={setSponsor} disabled={busy} />
            <Btn tone="gold" size="lg" label={tr(busy ? 'friends.creating' : 'friends.create')} disabled={busy} onPress={create} />
            <Body muted style={{ textAlign: 'center' }}>{tr('friends.orFind')}</Body>
            <View style={styles.searchRow}>
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder={tr('friends.searchHint')}
                placeholderTextColor={t.muted}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                onSubmitEditing={find}
                style={[field, { flex: 1 }]}
                accessibilityLabel={tr('friends.searchHint')}
              />
              <Btn tone="teal" size="md" icon="search" a11yLabel={tr('friends.search')} disabled={searching || search.trim().length < 2} onPress={find} />
            </View>
            {found && found.length === 0 && <Body muted style={{ textAlign: 'center' }}>{tr('friends.noneFound')}</Body>}
            {found?.map((p) => (
              <View key={p.uid} style={styles.player}>
                <View style={styles.playerTile}>
                  <Text style={styles.playerInitial}>{p.name.trim().charAt(0).toUpperCase() || '?'}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={[styles.playerName, { color: t.text }]}>{p.name}</Text>
                  {p.friend && <Text style={[styles.playerNote, { color: t.teal }]}>{tr('friends.isFriend')}</Text>}
                </View>
                <Btn tone="gold" size="sm" label={tr('friends.challenge')} disabled={busy} onPress={() => challenge(p.uid, p.name)} />
              </View>
            ))}
          </>
        )}
      </Panel>

      <Panel>
        <Heading>{tr('friends.gotCode')}</Heading>
        <TextInput
          value={typed}
          onChangeText={setTyped}
          onSubmitEditing={join}
          placeholder="ABC123"
          placeholderTextColor={t.muted}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={8}
          accessibilityLabel={tr('friends.codeLabel')}
          style={codeField}
        />
        <Btn tone="teal" size="lg" label={tr('friends.join')} onPress={join} />
      </Panel>

      {error && <Text style={[styles.error, { color: t.danger }]}>{error}</Text>}
      <StakeNote stake={stake} onChange={setStake} disabled={!!code} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  player: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 14, backgroundColor: 'rgba(13,8,32,0.5)' },
  playerTile: { width: 36, height: 36, borderRadius: 11, backgroundColor: '#2A1846', alignItems: 'center', justifyContent: 'center' },
  playerInitial: { fontFamily: fonts.display, fontSize: 16, color: '#FFC93C' },
  playerName: { fontFamily: fonts.black, fontSize: 15 },
  playerNote: { fontFamily: fonts.bold, fontSize: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tiles: { flexDirection: 'row', gap: 6 },
  tile: {
    flex: 1,
    height: 58,
    borderRadius: 12,
    backgroundColor: '#8B5A2B',
    borderBottomWidth: 5,
    borderBottomColor: '#4A2509',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileText: { fontFamily: fonts.display, fontSize: 30, color: '#FFF4E0', textShadowColor: '#3A1E08', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  waiting: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: 'rgba(46,196,182,0.12)' },
  error: { fontFamily: fonts.black, textAlign: 'center' },
});
