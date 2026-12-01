import type { VariantId } from '@bao/engine';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { BoardPreview } from '@/components/BoardPreview';
import { pitSizeFor } from '@/game/boardLayout';
import { VARIANTS, variantInfo } from '@/game/variants';
import { GUIDE_TOPICS, GuideTopic, guideFor } from '@/guide';
import { fillVars, settingsVars } from '@/game/settingsText';
import { useI18n } from '@/i18n';
import { useSettings } from '@/online/account';
import { fonts, useTheme } from '@/theme';
import { Body, Btn, Heading, Panel, Screen } from '@/ui';

export default function GuidePage() {
  const t = useTheme();
  const { lang, t: tr } = useI18n();
  const params = useLocalSearchParams<{ topic: string }>();
  const topic = (GUIDE_TOPICS.includes(params.topic as GuideTopic) ? params.topic : 'basics') as GuideTopic;
  const page = guideFor(lang)[topic];
  // The guide quotes live numbers (stakes, house cut, time per move) from the remote settings.
  const vars = settingsVars(useSettings(), lang);
  const isGame = VARIANTS.some((v) => v.id === topic);
  const { width } = useWindowDimensions();
  // Fits inside the panel: page padding (2 × 16) and the panel's own padding and border (2 × 18).
  const pit = isGame ? pitSizeFor(variantInfo(topic as VariantId), Math.min(width, 760) - 68) : 0;
  // The board as at a real table: the reader's side at the bottom, sized to the page width.
  const caption =
    topic === 'bao-kiswahili'
      ? tr('guide.nyumba')
      : tr('guide.yourSide');

  return (
    <Screen sky="dusk" contentStyle={{ maxWidth: 760 }}>
      <Stack.Screen options={{ title: page.title }} />
      <Body style={styles.summary}>{page.summary}</Body>

      {isGame && (
        <Panel border={t.accent} style={styles.diagram}>
          <View accessible accessibilityLabel={tr('guide.start')} style={{ alignSelf: 'stretch', gap: 10, alignItems: 'center' }}>
            <Heading style={{ alignSelf: 'flex-start' }}>{tr('guide.start')}</Heading>
            <BoardPreview id={topic as VariantId} size={pit} />
            <Body muted style={{ textAlign: 'center', marginTop: 6 }}>{caption}</Body>
          </View>
        </Panel>
      )}

      {page.sections.map((section, n) => (
        <Panel key={section.heading}>
          <View style={styles.sectionHead}>
            <View style={styles.num}>
              <Text style={styles.numText}>{n + 1}</Text>
            </View>
            <Heading style={{ flex: 1 }}>{section.heading}</Heading>
          </View>
          {section.points.map((point, i) => (
            <View key={i} style={styles.point}>
              <View style={styles.seed} />
              <Text style={[styles.pointText, { color: '#F0E6FF' }]}>{fillVars(point, vars)}</Text>
            </View>
          ))}
        </Panel>
      ))}

      {isGame && (
        <Btn
          tone="gold"
          size="lg"
          icon="play"
          label={tr('guide.play')}
          onPress={() => router.push({ pathname: '/game/[variant]', params: { variant: topic, opponent: 'easy' } })}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { fontSize: 16, color: '#E6D9FF' },
  diagram: { alignItems: 'center' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  num: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#8B5A2B', alignItems: 'center', justifyContent: 'center' },
  numText: { fontFamily: fonts.display, fontSize: 16, color: '#FFF4E0' },
  point: { flexDirection: 'row', gap: 10 },
  seed: { width: 10, height: 10, borderRadius: 5, marginTop: 7, backgroundColor: '#EBD9A8', borderBottomWidth: 2, borderColor: '#8E713E' },
  pointText: { flex: 1, fontSize: 15, lineHeight: 22, fontFamily: fonts.bold },
});
