import { router, Stack } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { GUIDE_TOPICS, guideFor } from '@/guide';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme';

/** List of guide pages: getting started, then one per game. */
export default function GuideIndex() {
  const t = useTheme();
  const { lang, t: tr } = useI18n();
  const guide = guideFor(lang);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: tr('guide.title') }} />
      {GUIDE_TOPICS.map((topic) => (
        <Pressable
          key={topic}
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/guide/[topic]', params: { topic } })}
          style={({ pressed }) => [
            styles.card,
            { backgroundColor: t.card, borderColor: topic === 'basics' ? t.accent : t.border, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Text style={[styles.title, { color: t.text }]}>{guide[topic].title}</Text>
          <Text style={{ color: t.muted, fontSize: 15 }}>{guide[topic].summary}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' },
  card: { borderWidth: 2, borderRadius: 16, padding: 16, gap: 4 },
  title: { fontSize: 19, fontWeight: '800' },
});
