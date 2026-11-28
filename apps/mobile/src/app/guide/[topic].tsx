import { baoBoard, getVariant, VariantId } from '@bao/engine';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Board } from '@/components/Board';
import { restFrame } from '@/game/useAnimator';
import { VARIANTS, variantInfo } from '@/game/variants';
import { GUIDE_TOPICS, GuideTopic, guideFor } from '@/guide';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme';

const NO_PITS = new Set<number>();
const noop = () => {};

/** Starting position of a game, drawn with the real board component (not interactive). */
function StartingBoard({ id }: { id: VariantId }) {
  const variant = getVariant(id);
  const frame = useMemo(() => restFrame(variant.initialState()), [variant]);
  const squares = useMemo(
    () => (id === 'bao-kiswahili' ? new Set([baoBoard.nyumbaPit(0), baoBoard.nyumbaPit(1)]) : NO_PITS),
    [id],
  );
  return (
    <Board
      info={variantInfo(id)}
      variant={variant}
      frame={frame}
      legalPits={NO_PITS}
      selectedPit={null}
      squarePits={squares}
      onPitPress={noop}
    />
  );
}

export default function GuidePage() {
  const t = useTheme();
  const { lang, t: tr } = useI18n();
  const params = useLocalSearchParams<{ topic: string }>();
  const topic = (GUIDE_TOPICS.includes(params.topic as GuideTopic) ? params.topic : 'basics') as GuideTopic;
  const page = guideFor(lang)[topic];
  const isGame = VARIANTS.some((v) => v.id === topic);
  // The board as at a real table: the reader's side at the bottom, sized to the page width.
  const caption =
    topic === 'bao-kiswahili'
      ? tr('guide.nyumba')
      : tr('guide.yourSide');

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: page.title }} />
      <Text style={[styles.summary, { color: t.muted }]}>{page.summary}</Text>

      {isGame && (
        <View style={styles.diagram} accessible accessibilityLabel={tr('guide.start')}>
          <Text style={[styles.heading, { color: t.text }]}>{tr('guide.start')}</Text>
          <StartingBoard id={topic as VariantId} />
          <Text style={[styles.caption, { color: t.muted }]}>
            {caption}
          </Text>
        </View>
      )}

      {page.sections.map((section) => (
        <View key={section.heading} style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
          <Text style={[styles.heading, { color: t.text }]} accessibilityRole="header">
            {section.heading}
          </Text>
          {section.points.map((point, i) => (
            <View key={i} style={styles.point}>
              <Text style={[styles.bullet, { color: t.accent }]}>•</Text>
              <Text style={[styles.pointText, { color: t.text }]}>{point}</Text>
            </View>
          ))}
        </View>
      ))}

      {isGame && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/game/[variant]', params: { variant: topic, opponent: 'easy' } })}
          style={({ pressed }) => [styles.play, { backgroundColor: t.accent, opacity: pressed ? 0.8 : 1 }]}
        >
          <Text style={styles.playText}>{tr('guide.play')}</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' },
  summary: { fontSize: 16 },
  diagram: { gap: 8, alignItems: 'center' },
  caption: { fontSize: 13, textAlign: 'center' },
  card: { borderWidth: 2, borderRadius: 16, padding: 16, gap: 8 },
  heading: { fontSize: 18, fontWeight: '800' },
  point: { flexDirection: 'row', gap: 8 },
  bullet: { fontSize: 16, lineHeight: 23, fontWeight: '900' },
  pointText: { flex: 1, fontSize: 16, lineHeight: 23 },
  play: { borderRadius: 999, paddingVertical: 14, alignItems: 'center', minHeight: 48 },
  playText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});
