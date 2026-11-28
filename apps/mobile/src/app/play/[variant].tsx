import type { Level } from '@bao/ai';
import type { VariantId } from '@bao/engine';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { VARIANTS, variantInfo } from '@/game/variants';
import { StringKey, useT } from '@/i18n';
import { fonts, useTheme } from '@/theme';
import { BOT_LOOK, BotFace, Body, Btn, Icon, Screen } from '@/ui';

const LEVELS: Level[] = ['easy', 'medium', 'hard'];
const LINES: Record<Level, StringKey> = { easy: 'play.easyLine', medium: 'play.mediumLine', hard: 'play.hardLine' };

/** Before a game on this device: the three computer characters, or pass & play. */
export default function ChooseOpponent() {
  const t = useTheme();
  const tr = useT();
  const params = useLocalSearchParams<{ variant: string }>();
  const variant = (VARIANTS.some((v) => v.id === params.variant) ? params.variant : VARIANTS[0]!.id) as VariantId;
  const [picked, setPicked] = useState<Level>('medium');

  const start = (opponent: Level | 'local') =>
    router.push({ pathname: '/game/[variant]', params: { variant, opponent } });

  return (
    <Screen sky="dusk">
      <Stack.Screen options={{ title: tr('play.title') }} />
      <Text style={[styles.game, { color: t.muted }]}>{variantInfo(variant).title}</Text>

      {LEVELS.map((level, i) => {
        const look = BOT_LOOK[level];
        const on = level === picked;
        return (
          <Pressable
            key={level}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${look.name}, ${tr(`level.${level}`)}. ${tr(LINES[level])}`}
            onPress={() => setPicked(level)}
            style={({ pressed }) => [
              styles.card,
              on ? styles.cardOn : styles.cardOff,
              { opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <View style={[styles.face, { backgroundColor: '#120B2A', borderColor: on ? look.glow : 'rgba(255,255,255,0.2)' }]}>
              <View style={[styles.faceGlow, { backgroundColor: look.glow }]} />
              <BotFace level={level} size={66} />
            </View>
            <View style={styles.cardText}>
              <Text style={[styles.name, { color: t.text }]}>{look.name}</Text>
              <Text style={[styles.level, { color: look.markColor }]}>{tr(`level.${level}`)}</Text>
              <Text style={[styles.line, { color: '#E6D9FF' }]}>{tr(LINES[level])}</Text>
              <View style={styles.pips} accessible accessibilityLabel={tr('play.levelOf', { n: i + 1 })}>
                {LEVELS.map((_, k) => (
                  <View key={k} style={[styles.pip, { backgroundColor: k <= i ? look.glow : 'rgba(255,255,255,0.15)' }]} />
                ))}
              </View>
            </View>
          </Pressable>
        );
      })}

      <View style={styles.local}>
        <Icon name="phone" size={34} color={t.teal} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.localTitle, { color: t.text }]}>{tr('level.local')}</Text>
          <Body muted>{tr('play.localLine')}</Body>
        </View>
        <Btn tone="teal" size="sm" icon="play" a11yLabel={tr('level.local')} onPress={() => start('local')} faceStyle={{ width: 52 }} />
      </View>

      <Body muted style={{ textAlign: 'center' }}>{tr('play.practice')}</Body>
      <Btn tone="gold" size="xl" iconRight="play" label={tr('play.start', { name: BOT_LOOK[picked].name })} onPress={() => start(picked)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  game: { fontFamily: fonts.black, fontSize: 13, letterSpacing: 1, textTransform: 'uppercase', textAlign: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 22, borderWidth: 3, borderBottomWidth: 7 },
  cardOn: { backgroundColor: '#3D2466', borderColor: '#FFC93C', borderBottomColor: '#A35A00' },
  cardOff: { backgroundColor: '#1F1239', borderColor: '#3A2260', borderBottomColor: '#0D0820' },
  face: { width: 84, height: 84, borderRadius: 22, borderWidth: 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  faceGlow: { position: 'absolute', width: 70, height: 70, borderRadius: 35, top: 4, opacity: 0.45 },
  cardText: { flex: 1, gap: 3 },
  name: { fontFamily: fonts.display, fontSize: 24 },
  level: { fontFamily: fonts.black, fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase' },
  line: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18 },
  pips: { flexDirection: 'row', gap: 4, marginTop: 2 },
  pip: { width: 14, height: 14, borderRadius: 7 },
  local: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 20,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#4B2C78',
    backgroundColor: 'rgba(13,8,32,0.72)',
  },
  localTitle: { fontFamily: fonts.display, fontSize: 19 },
});
