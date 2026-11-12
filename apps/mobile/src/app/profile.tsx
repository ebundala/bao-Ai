import type { Friend, VariantId } from '@bao/engine';
import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { VARIANTS } from '@/game/variants';
import { useAccount } from '@/online/account';
import { challengeFriend, claimDailyBonus, errorText, removeFriend, setName, watchFriends } from '@/online/api';
import { useTheme } from '@/theme';

export default function ProfileScreen() {
  const t = useTheme();
  const { uid, profile, wallet, online } = useAccount();
  const [name, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [challengeVariant, setChallengeVariant] = useState<VariantId>(VARIANTS[0]!.id);

  useEffect(() => setDraft(profile?.name ?? ''), [profile?.name]);
  useEffect(() => (uid ? watchFriends(uid, setFriends) : undefined), [uid]);

  if (!online) {
    return (
      <View style={[styles.center, { backgroundColor: t.bg }]}>
        <Stack.Screen options={{ title: 'Profile' }} />
        <Text style={{ color: t.muted, textAlign: 'center' }}>Connect to the internet to see your profile.</Text>
      </View>
    );
  }

  const run = async (fn: () => Promise<string | null>) => {
    setMessage(null);
    try {
      setMessage(await fn());
    } catch (e) {
      setMessage(errorText(e));
    }
  };

  const save = () =>
    run(async () => {
      setSaving(true);
      try {
        const res = await setName({ name });
        return `Saved as ${res.name}`;
      } finally {
        setSaving(false);
      }
    });

  // Creates an invite, notifies the friend, then waits for them on the invite screen.
  const challenge = (f: Friend) =>
    run(async () => {
      const { code } = await challengeFriend({ uid: f.uid, variant: challengeVariant });
      router.push({ pathname: '/friends', params: { code, variant: challengeVariant } });
      return null;
    });

  const rated = VARIANTS.filter((v) => profile?.stats?.[v.id]);

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Profile' }} />

      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={[styles.label, { color: t.muted }]}>Your name</Text>
        <View style={styles.row}>
          <TextInput
            value={name}
            onChangeText={setDraft}
            maxLength={20}
            accessibilityLabel="Your name"
            style={[styles.input, { color: t.text, borderColor: t.border }]}
          />
          <Pressable
            accessibilityRole="button"
            disabled={saving || name.trim() === profile?.name}
            onPress={save}
            style={[styles.small, { backgroundColor: t.accent, opacity: saving || name.trim() === profile?.name ? 0.5 : 1 }]}
          >
            <Text style={styles.smallText}>Save</Text>
          </Pressable>
        </View>
      </View>

      <View style={[styles.card, styles.coinsCard, { backgroundColor: t.card, borderColor: t.border }]}>
        <View>
          <Text style={[styles.label, { color: t.muted }]}>Coins</Text>
          <Text style={[styles.big, { color: t.text }]}>{wallet?.coins ?? 0}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => run(async () => `+50 coins! You now have ${(await claimDailyBonus({})).coins}.`)}
          style={[styles.small, { backgroundColor: t.accent }]}
        >
          <Text style={styles.smallText}>Daily bonus</Text>
        </Pressable>
      </View>

      {message && <Text style={{ color: t.accent, textAlign: 'center', fontWeight: '700' }}>{message}</Text>}

      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={[styles.heading, { color: t.text }]}>Ratings</Text>
        {rated.length === 0 ? (
          <Text style={{ color: t.muted }}>Play online to get a rating.</Text>
        ) : (
          rated.map((v) => {
            const st = profile!.stats[v.id]!;
            return (
              <View key={v.id} style={styles.statRow}>
                <Text style={[styles.statName, { color: t.text }]}>{v.title}</Text>
                <Text style={[styles.rating, { color: t.accent }]}>{profile!.ratings[v.id]}</Text>
                <Text style={{ color: t.muted }}>
                  {st.won}W {st.played - st.won - st.drawn}L{st.drawn ? ` ${st.drawn}D` : ''}
                </Text>
              </View>
            );
          })
        )}
      </View>

      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={[styles.heading, { color: t.text }]}>Friends</Text>
        {friends.length === 0 ? (
          <Text style={{ color: t.muted }}>After an online game, tap “Add friend” to keep in touch.</Text>
        ) : (
          <>
            <View style={styles.chips}>
              {VARIANTS.map((v) => {
                const on = v.id === challengeVariant;
                return (
                  <Pressable
                    key={v.id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    onPress={() => setChallengeVariant(v.id)}
                    style={[styles.chip, { borderColor: t.accent, backgroundColor: on ? t.accent : t.card }]}
                  >
                    <Text style={{ color: on ? '#fff' : t.accent, fontWeight: '700', fontSize: 13 }}>{v.title}</Text>
                  </Pressable>
                );
              })}
            </View>
            {friends.map((f) => (
              <View key={f.uid} style={styles.friendRow}>
                <Text style={[styles.statName, { color: t.text }]}>{f.name}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Challenge ${f.name}`}
                  onPress={() => challenge(f)}
                  style={[styles.small, { backgroundColor: t.accent }]}
                >
                  <Text style={styles.smallText}>Challenge</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${f.name}`}
                  onPress={() => run(async () => (await removeFriend({ uid: f.uid }), null))}
                  style={styles.remove}
                >
                  <Text style={{ color: t.muted, fontWeight: '700' }}>Remove</Text>
                </Pressable>
              </View>
            ))}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { borderWidth: 2, borderRadius: 16, padding: 16, gap: 10 },
  coinsCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  heading: { fontSize: 18, fontWeight: '800' },
  big: { fontSize: 34, fontWeight: '900', fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  input: { flex: 1, borderWidth: 2, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 17 },
  small: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10, minHeight: 44, justifyContent: 'center' },
  smallText: { color: '#fff', fontWeight: '800' },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statName: { flex: 1, fontSize: 16, fontWeight: '700' },
  rating: { fontSize: 18, fontWeight: '900', fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, minHeight: 36, justifyContent: 'center' },
  friendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  remove: { padding: 10, minHeight: 44, justifyContent: 'center' },
});
