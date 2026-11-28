import type { VariantId } from '@bao/engine';
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { VARIANTS } from '@/game/variants';
import { useT } from '@/i18n';
import { useAccount } from '@/online/account';
import { errorText, fetchLeaderboard, LeaderboardRow } from '@/online/api';
import { fonts, useTheme } from '@/theme';
import { Chip, Icon, Screen } from '@/ui';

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

  const podium = rows && rows.length >= 3 ? rows.slice(0, 3) : null;
  const list = podium ? rows!.slice(3) : (rows ?? []);
  const label = (item: LeaderboardRow, index: number) =>
    tr('leader.row', { rank: index + 1, name: item.name + (item.uid === uid ? tr('leader.you') : ''), rating: item.rating });

  return (
    <Screen sky="gold" scroll={false}>
      <Stack.Screen options={{ title: tr('leader.title') }} />
      <View style={styles.page}>
        <View style={styles.tabs} accessibilityRole="tablist">
          {VARIANTS.map((v) => (
            <Chip key={v.id} role="tab" label={v.title} on={v.id === variant} onPress={() => setVariant(v.id)} />
          ))}
        </View>

        {!online ? (
          <Empty icon="wifiOff" text={tr('leader.offline')} />
        ) : error ? (
          <Text style={[styles.error, { color: t.danger }]}>{error}</Text>
        ) : rows === null ? (
          <ActivityIndicator color={t.accent} style={{ marginTop: 24 }} />
        ) : rows.length === 0 ? (
          <Empty icon="ranks" text={tr('leader.empty')} />
        ) : (
          <FlatList
            data={list}
            keyExtractor={(r) => r.uid}
            contentContainerStyle={{ gap: 6, paddingBottom: 24 }}
            ListHeaderComponent={
              podium ? (
                <View style={styles.podium}>
                  {[1, 0, 2].map((i) => {
                    const item = podium[i]!;
                    const m = PODIUM[i]!;
                    return (
                      <View key={item.uid} style={styles.step} accessible accessibilityLabel={label(item, i)}>
                        <View style={[styles.medal, { width: m.size, height: m.size, borderRadius: m.size / 2, borderColor: m.color }]}>
                          <Text style={styles.medalText}>{item.name.trim().charAt(0).toUpperCase() || '?'}</Text>
                        </View>
                        <Text numberOfLines={1} style={[styles.stepName, { color: t.text }]}>
                          {item.name}
                          {item.uid === uid ? tr('leader.you') : ''}
                        </Text>
                        <View style={[styles.block, { height: m.height }]}>
                          <Text style={[styles.place, { color: m.color }]}>{i + 1}</Text>
                          <Text style={[styles.blockRating, { color: t.text }]}>{item.rating}</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : undefined
            }
            renderItem={({ item, index }) => {
              const rank = index + (podium ? 3 : 0);
              const me = item.uid === uid;
              return (
                <View style={[styles.row, me && styles.meRow]} accessible accessibilityLabel={label(item, rank)}>
                  <Text style={[styles.rank, { color: t.muted }]}>{rank + 1}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.name, { color: t.text }]} numberOfLines={1}>
                      {item.name}
                      {me ? tr('leader.you') : ''}
                    </Text>
                    <Text style={[styles.games, { color: t.muted }]}>
                      {tr(item.played === 1 ? 'leader.game' : 'leader.games', { n: item.played })}
                    </Text>
                  </View>
                  <Text style={[styles.rating, { color: t.accent }]}>{item.rating}</Text>
                </View>
              );
            }}
          />
        )}
      </View>
    </Screen>
  );
}

function Empty({ icon, text }: { icon: 'wifiOff' | 'ranks'; text: string }) {
  return (
    <View style={styles.empty}>
      <Icon name={icon} size={64} color="#FFC93C" stroke={1.6} />
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

/** First, second and third: medal colour, portrait size and step height. */
const PODIUM = [
  { color: '#FFC93C', size: 62, height: 104 },
  { color: '#DCD5EA', size: 52, height: 80 },
  { color: '#D98A52', size: 52, height: 64 },
];

const styles = StyleSheet.create({
  page: { flex: 1, padding: 16, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  error: { fontFamily: fonts.black, textAlign: 'center', marginTop: 24 },
  empty: { alignItems: 'center', gap: 14, marginTop: 48, paddingHorizontal: 24 },
  emptyText: { fontFamily: fonts.display, fontSize: 20, color: '#FFF4E0', textAlign: 'center' },
  podium: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 8, paddingTop: 8, paddingBottom: 14 },
  step: { flex: 1, maxWidth: 120, alignItems: 'center', gap: 6 },
  medal: { backgroundColor: '#2A1846', borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  medalText: { fontFamily: fonts.display, fontSize: 22, color: '#FFF4E0' },
  stepName: { fontFamily: fonts.black, fontSize: 13, maxWidth: '100%' },
  block: {
    alignSelf: 'stretch',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    backgroundColor: '#8B5A2B',
    borderBottomWidth: 5,
    borderBottomColor: '#4A2509',
    alignItems: 'center',
    justifyContent: 'center',
  },
  place: { fontFamily: fonts.display, fontSize: 30, textShadowColor: '#3A1E08', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  blockRating: { fontFamily: fonts.display, fontSize: 15 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#3A2260',
    backgroundColor: 'rgba(13,8,32,0.72)',
  },
  meRow: { borderColor: '#FFC93C', backgroundColor: 'rgba(255,201,60,0.16)' },
  rank: { width: 28, fontFamily: fonts.display, fontSize: 18 },
  name: { fontSize: 15, fontFamily: fonts.black },
  games: { fontSize: 11, fontFamily: fonts.bold },
  rating: { fontSize: 20, fontFamily: fonts.display, minWidth: 52, textAlign: 'right' },
});
