import type { VariantId } from '@bao/engine';
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { VARIANTS } from '@/game/variants';
import { useT } from '@/i18n';
import { useAccount } from '@/online/account';
import { errorText, fetchLeaderboard, LeaderboardRow } from '@/online/api';
import { useTheme } from '@/theme';

export default function LeaderboardScreen() {
  const t = useTheme();
  const tr = useT();
  const { uid, online } = useAccount();
  const [variant, setVariant] = useState<VariantId>(VARIANTS[0]!.id);
  const [rows, setRows] = useState<LeaderboardRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!online) return;
    let live = true;
    setRows(null);
    setError(null);
    fetchLeaderboard(variant).then(
      (r) => live && setRows(r),
      (e) => live && setError(errorText(e)),
    );
    return () => {
      live = false;
    };
  }, [variant, online]);

  return (
    <View style={[styles.page, { backgroundColor: t.bg }]}>
      <Stack.Screen options={{ title: tr('leader.title') }} />
      <View style={styles.tabs} accessibilityRole="tablist">
        {VARIANTS.map((v) => {
          const on = v.id === variant;
          return (
            <Pressable
              key={v.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => setVariant(v.id)}
              style={[styles.tab, { borderColor: t.accent, backgroundColor: on ? t.accent : t.card }]}
            >
              <Text style={{ color: on ? '#fff' : t.accent, fontWeight: '700', fontSize: 13 }}>{v.title}</Text>
            </Pressable>
          );
        })}
      </View>

      {!online ? (
        <Text style={[styles.empty, { color: t.muted }]}>{tr('leader.offline')}</Text>
      ) : error ? (
        <Text style={[styles.empty, { color: t.capture }]}>{error}</Text>
      ) : rows === null ? (
        <ActivityIndicator color={t.accent} style={{ marginTop: 24 }} />
      ) : rows.length === 0 ? (
        <Text style={[styles.empty, { color: t.muted }]}>{tr('leader.empty')}</Text>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.uid}
          contentContainerStyle={{ gap: 6, paddingBottom: 24 }}
          renderItem={({ item, index }) => {
            const me = item.uid === uid;
            return (
              <View
                style={[styles.row, { backgroundColor: me ? t.accent : t.card, borderColor: t.border }]}
                accessibilityLabel={tr('leader.row', { rank: index + 1, name: item.name + (me ? tr('leader.you') : ''), rating: item.rating })}
              >
                <Text style={[styles.rank, { color: me ? '#fff' : t.muted }]}>{index + 1}</Text>
                <Text style={[styles.name, { color: me ? '#fff' : t.text }]} numberOfLines={1}>
                  {item.name}
                  {me ? tr('leader.you') : ''}
                </Text>
                <Text style={[styles.games, { color: me ? '#fff' : t.muted }]}>{tr(item.played === 1 ? 'leader.game' : 'leader.games', { n: item.played })}</Text>
                <Text style={[styles.rating, { color: me ? '#fff' : t.accent }]}>{item.rating}</Text>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 16, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tab: { borderWidth: 2, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, minHeight: 40, justifyContent: 'center' },
  empty: { textAlign: 'center', marginTop: 24 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, padding: 12 },
  rank: { width: 28, fontWeight: '800', fontVariant: ['tabular-nums'] },
  name: { flex: 1, fontSize: 16, fontWeight: '700' },
  games: { fontSize: 12 },
  rating: { fontSize: 18, fontWeight: '900', fontVariant: ['tabular-nums'], minWidth: 52, textAlign: 'right' },
});
