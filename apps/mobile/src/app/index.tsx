import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VARIANTS, variantBlurb, variantOrigin } from '@/game/variants';
import { useT } from '@/i18n';
import { useAccount } from '@/online/account';
import { useTheme } from '@/theme';
import { Coin } from '@/components/Coin';
import { useStake } from '@/components/Stake';

const OPPONENTS = ['easy', 'medium', 'hard', 'local'] as const;

export default function Home() {
  const t = useTheme();
  const tr = useT();
  const { online } = useAccount();
  const { coins } = useStake();
  const [open, setOpen] = useState<string | null>(VARIANTS[0]!.id);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={styles.page}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: t.text }]}>Bao</Text>
          {online && (
            <View style={styles.coinRow} accessible accessibilityLabel={tr('coins.label', { n: coins ?? 0 })}>
              <Coin size={22} />
              <Text style={[styles.coins, { color: t.text }]}>{coins ?? '…'}</Text>
            </View>
          )}
        </View>
        <Text style={[styles.subtitle, { color: t.muted }]}>{tr('home.subtitle')}</Text>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/online')}
          style={({ pressed }) => [styles.online, { backgroundColor: t.accent, opacity: pressed ? 0.8 : 1 }]}
        >
          <Text style={styles.onlineTitle}>{tr('home.online')}</Text>
          <Text style={styles.onlineSub}>{tr('home.onlineSub')}</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/friends')}
          style={({ pressed }) => [styles.friends, { borderColor: t.accent, backgroundColor: t.card, opacity: pressed ? 0.8 : 1 }]}
        >
          <Text style={[styles.friendsTitle, { color: t.text }]}>{tr('home.friends')}</Text>
          <Text style={[styles.friendsSub, { color: t.muted }]}>{tr('home.friendsSub')}</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/leagues')}
          style={({ pressed }) => [styles.friends, { borderColor: t.accent, backgroundColor: t.card, opacity: pressed ? 0.8 : 1 }]}
        >
          <Text style={[styles.friendsTitle, { color: t.text }]}>{tr('home.leagues')}</Text>
          <Text style={[styles.friendsSub, { color: t.muted }]}>{tr('home.leaguesSub')}</Text>
        </Pressable>

        <View style={styles.links}>
          {(
            [
              ['home.profile', '/profile'],
              ['home.leaderboard', '/leaderboard'],
              ['home.boards', '/shop'],
              ['home.guide', '/guide'],
            ] as const
          ).map(([label, href]) => (
            <Pressable
              key={href}
              accessibilityRole="link"
              onPress={() => router.push(href)}
              style={({ pressed }) => [styles.link, { borderColor: t.border, backgroundColor: t.card, opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={{ color: t.text, fontWeight: '700' }}>{tr(label)}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.section, { color: t.muted }]}>{tr('home.thisDevice')}</Text>

        {VARIANTS.map((v) => {
          const expanded = open === v.id;
          return (
            <View key={v.id} style={[styles.card, { backgroundColor: t.card, borderColor: expanded ? t.accent : t.border }]}>
              <Pressable onPress={() => setOpen(expanded ? null : v.id)} accessibilityRole="button" accessibilityState={{ expanded }}>
                <Text style={[styles.cardTitle, { color: t.text }]}>{v.title}</Text>
                <Text style={[styles.origin, { color: t.accent }]}>{variantOrigin(v.id)}</Text>
                <Text style={[styles.blurb, { color: t.muted }]}>{variantBlurb(v.id)}</Text>
              </Pressable>
              {expanded && (
                <View style={styles.choices}>
                  <Text style={[styles.choiceLabel, { color: t.muted }]}>{tr('home.playAgainst')}</Text>
                  <View style={styles.chips}>
                    {OPPONENTS.map((o) => (
                      <Pressable
                        key={o}
                        accessibilityRole="button"
                        onPress={() => router.push({ pathname: '/game/[variant]', params: { variant: v.id, opponent: o } })}
                        style={({ pressed }) => [
                          styles.chip,
                          { backgroundColor: o === 'local' ? t.card : t.accent, borderColor: t.accent, opacity: pressed ? 0.7 : 1 },
                        ]}
                      >
                        <Text style={{ color: o === 'local' ? t.accent : '#fff', fontWeight: '700' }}>{tr(`level.${o}`)}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
            </View>
          );
        })}

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 24 },
  title: { fontSize: 44, fontWeight: '900', letterSpacing: -1 },
  coinRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  coins: { fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  link: { flexGrow: 1, flexBasis: '45%', borderWidth: 2, borderRadius: 12, paddingVertical: 12, alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  subtitle: { fontSize: 16, marginBottom: 12 },
  online: { borderRadius: 16, padding: 18, gap: 2 },
  onlineTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  onlineSub: { color: '#fff', fontSize: 14, opacity: 0.9 },
  friends: { borderRadius: 16, borderWidth: 2, padding: 18, gap: 2 },
  friendsTitle: { fontSize: 20, fontWeight: '800' },
  friendsSub: { fontSize: 14 },
  section: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 8 },
  card: { borderRadius: 16, borderWidth: 2, padding: 16 },
  cardTitle: { fontSize: 20, fontWeight: '800' },
  origin: { fontSize: 13, fontWeight: '700', marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.5 },
  blurb: { fontSize: 15, marginTop: 6 },
  choices: { marginTop: 14 },
  choiceLabel: { fontSize: 13, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, borderWidth: 2, minHeight: 44, justifyContent: 'center' },
});
