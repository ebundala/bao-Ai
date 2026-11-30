import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { AccessibilityRole, AccessibilityState, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { fonts } from '@/theme';
import { drop } from './shadow';
import { Icon, IconName } from './Icon';

export type Tone = 'gold' | 'blue' | 'teal' | 'red' | 'green' | 'plum' | 'ghost';

interface ToneColors {
  top: string;
  bottom: string;
  edge: string;
  lip: string;
  ink: string;
  sub: string;
}

export const TONES: Record<Tone, ToneColors> = {
  gold: { top: '#FFD95A', bottom: '#F59A0B', edge: '#5A2E00', lip: '#A35A00', ink: '#4A2300', sub: '#6E3A00' },
  blue: { top: '#3D7BE0', bottom: '#2A56B8', edge: '#0E1F4A', lip: '#173375', ink: '#FFF4E0', sub: '#D6E4FF' },
  teal: { top: '#5EE6D6', bottom: '#2EC4B6', edge: '#06231F', lip: '#0F5650', ink: '#06231F', sub: '#0F4A44' },
  red: { top: '#D9502A', bottom: '#A8361A', edge: '#3A0F04', lip: '#6E200B', ink: '#FFF4E0', sub: '#FFE0D6' },
  green: { top: '#6FEA98', bottom: '#3BD16F', edge: '#0B3318', lip: '#1E7E3E', ink: '#0B3318', sub: '#0B3318' },
  plum: { top: '#3A2362', bottom: '#2A1846', edge: '#4B2C78', lip: '#0D0820', ink: '#FFF4E0', sub: '#C9B8E8' },
  ghost: { top: 'transparent', bottom: 'transparent', edge: '#4B2C78', lip: 'transparent', ink: '#FFC93C', sub: '#C9B8E8' },
};

type Size = 'xl' | 'lg' | 'md' | 'sm';
const SIZES: Record<Size, { h: number; font: number; lip: number; radius: number; pad: number; icon: number }> = {
  xl: { h: 70, font: 30, lip: 7, radius: 22, pad: 20, icon: 28 },
  lg: { h: 58, font: 22, lip: 6, radius: 20, pad: 18, icon: 24 },
  md: { h: 48, font: 17, lip: 4, radius: 15, pad: 14, icon: 20 },
  sm: { h: 44, font: 14, lip: 3, radius: 14, pad: 12, icon: 18 },
};

/**
 * The game's chunky button: a gradient face with a dark outline sitting on a coloured lip
 * that it presses down into. Every tappable action on every screen uses it.
 */
export function Btn({
  label,
  sub,
  icon,
  renderIcon,
  iconRight,
  tone = 'plum',
  size = 'md',
  onPress,
  disabled,
  style,
  faceStyle,
  a11yLabel,
  role = 'button',
  state,
  fill,
  lines = 1,
  children,
}: {
  label?: string;
  /** Small second line under the label. */
  sub?: string;
  icon?: IconName;
  /** Draws the left icon instead of `icon` (e.g. an animated one), given the tone's ink and size. */
  renderIcon?: (color: string, size: number) => ReactNode;
  iconRight?: IconName;
  tone?: Tone;
  size?: Size;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  faceStyle?: StyleProp<ViewStyle>;
  a11yLabel?: string;
  role?: AccessibilityRole;
  state?: AccessibilityState;
  /** Grow to fill a row. */
  fill?: boolean;
  lines?: number;
  /** Custom face content in place of the label. */
  children?: ReactNode;
}) {
  const c = TONES[tone];
  const s = SIZES[size];
  const lip = tone === 'ghost' ? 0 : s.lip;
  const display = size !== 'sm';
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={a11yLabel ?? (sub ? `${label}, ${sub}` : label)}
      accessibilityState={{ disabled: !!disabled, ...state }}
      disabled={disabled || !onPress}
      onPress={onPress}
      style={[{ opacity: disabled ? 0.5 : 1 }, fill && styles.fill, style]}
    >
      {({ pressed }) => {
        const down = pressed && !disabled ? Math.max(0, lip - 1) : 0;
        return (
          <View>
            {lip > 0 && <View style={[StyleSheet.absoluteFill, drop, { top: lip, borderRadius: s.radius, backgroundColor: c.lip }]} />}
            <LinearGradient
              colors={[c.top, c.bottom]}
              style={[
                styles.face,
                {
                  minHeight: s.h,
                  borderRadius: s.radius,
                  borderColor: c.edge,
                  borderWidth: tone === 'gold' || size === 'xl' ? 3 : 2,
                  paddingHorizontal: s.pad,
                  marginTop: down,
                  marginBottom: lip - down,
                },
                faceStyle,
              ]}
            >
              {tone !== 'ghost' && <View style={[styles.shine, { borderTopLeftRadius: s.radius, borderTopRightRadius: s.radius }]} />}
              {children ?? (
                <>
                  {renderIcon ? renderIcon(c.ink, s.icon) : icon && <Icon name={icon} size={s.icon} color={c.ink} stroke={2.6} />}
                  {label !== undefined && (
                    <View style={styles.text}>
                      <Text
                        numberOfLines={lines}
                        adjustsFontSizeToFit
                        minimumFontScale={0.7}
                        style={{
                          color: c.ink,
                          fontFamily: display ? fonts.display : fonts.black,
                          fontSize: s.font,
                          textAlign: 'center',
                          letterSpacing: size === 'xl' ? 1 : 0,
                        }}
                      >
                        {label}
                      </Text>
                      {sub ? (
                        <Text numberOfLines={2} style={{ color: c.sub, fontFamily: fonts.black, fontSize: 12, textAlign: 'center' }}>
                          {sub}
                        </Text>
                      ) : null}
                    </View>
                  )}
                  {iconRight && <Icon name={iconRight} size={s.icon} color={c.ink} stroke={2.6} />}
                </>
              )}
            </LinearGradient>
          </View>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flexGrow: 1, flexBasis: 0 },
  face: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, overflow: 'hidden' },
  shine: { position: 'absolute', top: 0, left: 0, right: 0, height: '46%', backgroundColor: 'rgba(255,255,255,0.1)' },
  text: { flexShrink: 1, alignItems: 'center' },
});
