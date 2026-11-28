import type { ReactNode } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, TextProps, TextStyle, View, ViewStyle } from 'react-native';
import { fonts } from '@/theme';

/** A dark, rounded card for a group of controls. */
export function Panel({
  children,
  style,
  border = '#4B2C78',
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  border?: string;
}) {
  return <View style={[styles.panel, { borderColor: border }, style]}>{children}</View>;
}

/** Big rounded display text (titles, numbers). */
export function Display({ style, ...rest }: TextProps & { style?: StyleProp<TextStyle> }) {
  return <Text {...rest} style={[styles.display, style]} />;
}

/** A panel's title. */
export function Heading({ style, ...rest }: TextProps & { style?: StyleProp<TextStyle> }) {
  return <Text accessibilityRole="header" {...rest} style={[styles.heading, style]} />;
}

/** Small spaced capitals over a group ("GAME", "ENTRY FEE"). */
export function Label({ style, ...rest }: TextProps & { style?: StyleProp<TextStyle> }) {
  return <Text {...rest} style={[styles.label, style]} />;
}

/** Body copy. */
export function Body({ style, muted, ...rest }: TextProps & { style?: StyleProp<TextStyle>; muted?: boolean }) {
  return <Text {...rest} style={[styles.body, muted && styles.muted, style]} />;
}

/** One choice in a group (game, fee, language). Selected chips are gold. */
export function Chip({
  label,
  on,
  onPress,
  disabled,
  role = 'radio',
  fill,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  disabled?: boolean;
  role?: 'radio' | 'tab' | 'button';
  fill?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={role === 'tab' ? { selected: on, disabled } : { checked: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        fill && styles.chipFill,
        on ? styles.chipOn : styles.chipOff,
        { opacity: disabled && !on ? 0.5 : pressed ? 0.8 : 1 },
      ]}
    >
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.chipText, { color: on ? "#4A2300" : "#E6D9FF" }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: 'rgba(13,8,32,0.72)',
    borderWidth: 2,
    borderRadius: 22,
    padding: 16,
    gap: 12,
  },
  display: { fontFamily: fonts.display, color: '#FFF4E0', fontSize: 24 },
  heading: { fontFamily: fonts.display, color: '#FFF4E0', fontSize: 20 },
  label: { fontFamily: fonts.black, color: '#C9B8E8', fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase' },
  body: { fontFamily: fonts.bold, color: '#FFF4E0', fontSize: 15, lineHeight: 21 },
  muted: { color: '#C9B8E8', fontSize: 13, lineHeight: 19 },
  chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  chipFill: { flexGrow: 1, flexBasis: 0 },
  chipOn: { backgroundColor: '#FFC93C', borderColor: '#5A2E00' },
  chipOff: { backgroundColor: 'transparent', borderColor: '#4B2C78' },
  chipText: { fontFamily: fonts.black, fontSize: 14 },
});
