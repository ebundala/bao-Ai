import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { ScrollView, ScrollViewProps, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import { fonts } from '@/theme';

/** Each area of the game has its own sky; all start from the header's colour at the top. */
const SKIES = {
  night: ['#1B1238', '#1B1238', '#120B2A'],
  dusk: ['#1B1238', '#3A1630', '#6B2E1A'],
  blue: ['#1B1238', '#1B1F4A', '#1E3A7A'],
  teal: ['#1B1238', '#16263F', '#124A45'],
  red: ['#1B1238', '#2E1434', '#4A1A20'],
  gold: ['#1B1238', '#4A2238', '#7A3A1A'],
  board: ['#1B1238', '#3A1A36', '#24143F'],
} as const;
export type Sky = keyof typeof SKIES;

/** A full-bleed sky behind a screen; `scenery` adds stars, the moon and a baobab. */
export function Backdrop({ sky = 'night', scenery }: { sky?: Sky; scenery?: boolean }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={SKIES[sky]} style={StyleSheet.absoluteFill} />
      {scenery && (
        <Svg width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="xMidYMin slice" style={StyleSheet.absoluteFill}>
          <G fill="#FFF4E0">
            <Circle cx={34} cy={120} r={1.4} opacity={0.8} />
            <Circle cx={90} cy={76} r={1} />
            <Circle cx={150} cy={150} r={1.2} opacity={0.6} />
            <Circle cx={250} cy={96} r={1} />
            <Circle cx={362} cy={84} r={1} />
            <Circle cx={210} cy={196} r={1} opacity={0.7} />
            <Circle cx={344} cy={226} r={1.1} />
            <Circle cx={60} cy={260} r={1} opacity={0.5} />
          </G>
          <Circle cx={318} cy={138} r={20} fill="#FFE7B0" opacity={0.9} />
          <Circle cx={326} cy={132} r={18} fill="#1B1238" />
          <G fill="#0D0820" opacity={0.8}>
            <Path d="M-20 300 C 10 260, 30 262, 44 284 L 52 230 C 36 222, 16 206, 8 190 C 26 198, 42 206, 52 208 C 48 190, 38 176, 24 168 C 42 170, 56 186, 62 200 L 66 174 C 64 160, 72 148, 84 142 C 80 156, 78 168, 80 182 C 90 168, 104 160, 120 158 C 106 170, 92 186, 86 208 L 88 262 C 96 280, 110 290, 130 300 Z" />
            <Ellipse cx={14} cy={168} rx={32} ry={12} />
            <Ellipse cx={88} cy={140} rx={30} ry={11} />
          </G>
        </Svg>
      )}
    </View>
  );
}

/** A screen: its sky, then content (scrolling by default, centred and width-capped). */
export function Screen({
  sky = 'night',
  scenery,
  scroll = true,
  children,
  contentStyle,
  scrollProps,
}: {
  sky?: Sky;
  scenery?: boolean;
  scroll?: boolean;
  children: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  scrollProps?: ScrollViewProps;
}) {
  return (
    <View style={styles.root}>
      <Backdrop sky={sky} scenery={scenery} />
      {scroll ? (
        <ScrollView contentContainerStyle={[styles.page, contentStyle]} {...scrollProps}>
          {children}
        </ScrollView>
      ) : (
        children
      )}
    </View>
  );
}

/** Text box style shared by every form field. */
export const field = {
  minHeight: 52,
  borderWidth: 2,
  borderColor: '#4B2C78',
  borderRadius: 15,
  paddingHorizontal: 14,
  backgroundColor: '#120B2A',
  color: '#FFF4E0',
  fontFamily: fonts.bold,
  fontSize: 16,
} as const;

/** A code box (invite and league codes): big, spaced and centred. */
export const codeField = { ...field, fontFamily: fonts.display, fontSize: 24, letterSpacing: 6, textAlign: 'center' } as const;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#120B2A' },
  page: { padding: 16, paddingBottom: 40, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' },
});
