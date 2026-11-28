import type { VariantId } from '@bao/engine';
import { router, Stack } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GUIDE_TOPICS, guideFor } from '@/guide';
import { useI18n } from '@/i18n';
import { fonts, useTheme } from '@/theme';
import { Icon, Screen } from '@/ui';

/** Each game's board shape and badge colour on its card. */
const BADGES: Record<VariantId, { text: string; color: string; ink: string }> = {
  'bao-kiswahili': { text: '4×8', color: '#8B5A2B', ink: '#FFF4E0' },
  'bao-kujifunza': { text: '4×8', color: '#C8A165', ink: '#3A2008' },
  oware: { text: '2×6', color: '#2EC4B6', ink: '#06231F' },
  kalah: { text: '2×6', color: '#3D7BE0', ink: '#FFF4E0' },
};

/** List of guide pages: getting started, then one per game. */
export default function GuideIndex() {
  const t = useTheme();
  const { lang, t: tr } = useI18n();
  const guide = guideFor(lang);

  return (
    <Screen sky="dusk">
      <Stack.Screen options={{ title: tr('guide.title') }} />
      {GUIDE_TOPICS.map((topic) => {
        const basics = topic === 'basics';
        const badge = basics ? null : BADGES[topic];
        return (
          <Pressable
            key={topic}
            accessibilityRole="link"
            onPress={() => router.push({ pathname: '/guide/[topic]', params: { topic } })}
            style={({ pressed }) => [styles.card, basics ? styles.basics : styles.game, { opacity: pressed ? 0.85 : 1 }]}
          >
            <View style={[styles.badge, { backgroundColor: badge?.color ?? '#4A2300' }]}>
              {badge ? (
                <Text style={[styles.badgeText, { color: badge.ink }]}>{badge.text}</Text>
              ) : (
                <Icon name="book" size={30} color={t.accent} stroke={2.2} />
              )}
            </View>
            <View style={styles.text}>
              <Text style={[styles.title, { color: basics ? '#4A2300' : t.text }]}>{guide[topic].title}</Text>
              <Text style={[styles.summary, { color: basics ? '#4A2300' : t.muted }]}>{guide[topic].summary}</Text>
            </View>
          </Pressable>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 22, borderWidth: 2, borderBottomWidth: 6 },
  basics: { backgroundColor: '#FFC93C', borderColor: '#5A2E00', borderBottomColor: '#A35A00', minHeight: 104 },
  game: { backgroundColor: '#2A1846', borderColor: '#4B2C78', borderBottomColor: '#0D0820', minHeight: 88 },
  badge: { width: 58, height: 58, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: fonts.display, fontSize: 22 },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.display, fontSize: 20 },
  summary: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18 },
});
