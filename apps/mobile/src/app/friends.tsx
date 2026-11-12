import type { VariantId } from '@bao/engine';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { VARIANTS, variantInfo } from '@/game/variants';
import { cancelInvite, createInvite, errorText, watchInvite } from '@/online/api';
import { ensureSignedIn } from '@/online/firebase';
import { registerForPush } from '@/online/push';
import { shareInvite } from '@/online/share';
import { useTheme } from '@/theme';

export default function FriendsScreen() {
  const t = useTheme();
  // A challenge from the profile screen arrives with its invite already created.
  const params = useLocalSearchParams<{ code?: string; variant?: string }>();
  const [variant, setVariant] = useState<VariantId>(
    VARIANTS.find((v) => v.id === params.variant)?.id ?? VARIANTS[0]!.id,
  );
  const [code, setCode] = useState<string | null>(params.code ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shared, setShared] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const joined = useRef(false);

  // Wait for the friend to join, then go straight to the game.
  useEffect(() => {
    if (!code) return;
    return watchInvite(
      code,
      (invite) => {
        if (invite?.gameId && !joined.current) {
          joined.current = true;
          router.replace({ pathname: '/online/[gameId]', params: { gameId: invite.gameId } });
        }
      },
      (e) => setError(errorText(e)),
    );
  }, [code]);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      await ensureSignedIn();
      const res = await createInvite({ variant });
      setCode(res.code);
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
    setShared(how === 'copied' ? 'Invite copied. Paste it into WhatsApp or a message.' : null);
  };

  const cancel = async () => {
    if (code) await cancelInvite({ code }).catch(() => {});
    setCode(null);
    setShared(null);
  };

  const join = () => {
    const c = typed.toUpperCase().replace(/[\s-]/g, '');
    if (c.length !== 6) {
      setError('Invite codes have 6 letters and numbers');
      return;
    }
    router.push({ pathname: '/join/[code]', params: { code: c } });
  };

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Play with a friend' }} />

      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={[styles.heading, { color: t.text }]}>Invite a friend</Text>
        {code ? (
          <>
            <Text style={{ color: t.muted }}>Send this code to your friend</Text>
            <Text selectable style={[styles.code, { color: t.text }]} accessibilityLabel={`Invite code ${code.split('').join(' ')}`}>
              {code}
            </Text>
            <Pressable accessibilityRole="button" onPress={share} style={[styles.primary, { backgroundColor: t.accent }]}>
              <Text style={styles.primaryText}>Share invite</Text>
            </Pressable>
            {shared && <Text style={{ color: t.muted, textAlign: 'center' }}>{shared}</Text>}
            <View style={styles.row}>
              <ActivityIndicator color={t.accent} />
              <Text style={{ color: t.text }}>Waiting for your friend to join…</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={cancel} style={styles.secondary}>
              <Text style={{ color: t.accent, fontWeight: '700' }}>Cancel invite</Text>
            </Pressable>
          </>
        ) : (
          <>
            <View style={styles.chips}>
              {VARIANTS.map((v) => {
                const on = v.id === variant;
                return (
                  <Pressable
                    key={v.id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    onPress={() => setVariant(v.id)}
                    style={[styles.chip, { borderColor: t.accent, backgroundColor: on ? t.accent : t.card }]}
                  >
                    <Text style={{ color: on ? '#fff' : t.accent, fontWeight: '700' }}>{v.title}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={create}
              style={[styles.primary, { backgroundColor: t.accent, opacity: busy ? 0.6 : 1 }]}
            >
              <Text style={styles.primaryText}>{busy ? 'Creating…' : 'Create invite'}</Text>
            </Pressable>
          </>
        )}
      </View>

      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={[styles.heading, { color: t.text }]}>Got a code?</Text>
        <TextInput
          value={typed}
          onChangeText={setTyped}
          onSubmitEditing={join}
          placeholder="ABC123"
          placeholderTextColor={t.muted}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={8}
          accessibilityLabel="Invite code"
          style={[styles.input, { color: t.text, borderColor: t.border }]}
        />
        <Pressable accessibilityRole="button" onPress={join} style={[styles.primary, { backgroundColor: t.accent }]}>
          <Text style={styles.primaryText}>Join game</Text>
        </Pressable>
      </View>

      {error && <Text style={{ color: t.capture, textAlign: 'center' }}>{error}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' },
  card: { borderWidth: 2, borderRadius: 16, padding: 18, gap: 12 },
  heading: { fontSize: 18, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 2, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10, minHeight: 44, justifyContent: 'center' },
  code: { fontSize: 40, fontWeight: '900', letterSpacing: 8, textAlign: 'center', fontVariant: ['tabular-nums'] },
  primary: { borderRadius: 999, paddingVertical: 14, paddingHorizontal: 20, alignItems: 'center', minHeight: 48 },
  primaryText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  secondary: { padding: 10, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  input: {
    borderWidth: 2,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 6,
    textAlign: 'center',
  },
});
