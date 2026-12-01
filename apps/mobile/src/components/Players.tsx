import type { Level } from '@bao/ai';
import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode, useEffect } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useBoardColors } from '@/online/account';
import { WoodSurface } from './WoodSurface';
import { fonts, useTheme } from '@/theme';
import { BOT_LOOK, BotFace } from '@/ui/BotFace';
import { shade } from '@/ui/color';
import { Pit } from './Pit';

/** Gently fades its content in and out while `on`, to draw the eye to whose turn it is. */
export function Pulse({ on, style, children }: { on: boolean; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const o = useSharedValue(1);
  useEffect(() => {
    if (on) {
      o.value = withRepeat(withTiming(0.35, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true);
    } else {
      cancelAnimation(o);
      o.value = 1;
    }
    return () => cancelAnimation(o);
  }, [on, o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

/**
 * The opponent's portrait: a rounded tile with their initial, or the computer's carved mask
 * for its level. Ringed while it's their turn; their name (the character's, for the
 * computer) and the online rating below.
 */
export function Avatar({
  name,
  detail,
  bot,
  botLevel,
  color,
  active,
  size = 44,
}: {
  name: string;
  /** Small line under the avatar (online rating). */
  detail?: string;
  bot?: boolean;
  /** The computer's level, which picks its mask and name. */
  botLevel?: Level;
  color: string;
  active: boolean;
  size?: number;
}) {
  const t = useTheme();
  const ring = size + 10;
  const radius = size * 0.3;
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  const shown = bot && botLevel ? BOT_LOOK[botLevel].name : name;
  return (
    <View style={styles.avatar} accessible accessibilityLabel={detail ? `${name}, ${detail}` : name}>
      <View style={{ width: ring, height: ring, alignItems: 'center', justifyContent: 'center' }}>
        {active && <Pulse on style={[styles.ring, { borderRadius: radius + 5, borderColor: color }]} />}
        <LinearGradient
          colors={bot ? [shade(botLevel ? BOT_LOOK[botLevel].glow : color, -0.1), '#120B2A'] : [shade(color, 0.15), shade(color, -0.35)]}
          style={{
            width: size,
            height: size,
            borderRadius: radius,
            borderColor: color,
            borderWidth: 2,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {bot ? (
            <BotFace level={botLevel ?? 'medium'} size={size * 0.82} />
          ) : (
            <Text style={{ color: '#FFF4E0', fontFamily: fonts.display, fontSize: size * 0.5 }}>{initial}</Text>
          )}
        </LinearGradient>
      </View>
      <Text numberOfLines={1} style={[styles.name, { color: t.text, maxWidth: Math.max(ring + 20, 76) }]}>
        {shown}
      </Text>
      {detail ? (
        <Text numberOfLines={1} style={[styles.detail, { color: t.muted }]}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Seeds a player still holds off the board (Bao la Kiswahili namua), drawn as a pit of
 * their own set in a small piece of board, beside the player's right hand.
 */
export function StorePit({ count, size, label }: { count: number; size: number; label: string }) {
  const b = useBoardColors();
  return (
    <View style={[styles.pod, { backgroundColor: b.wood, borderColor: b.woodEdge }]}>
      <WoodSurface look={b} radius={11} />
      <Pit count={count} size={size} label={label} countAt={{ drop: 0.14, right: -0.06 }} />
    </View>
  );
}

/** A glowing bar along the edge of the board on the side whose turn it is. */
export function TurnBar({ color, edge }: { color: string; edge: 'top' | 'bottom' }) {
  return (
    <Pulse
      on
      style={[styles.bar, edge === 'top' ? { top: -9 } : { bottom: -9 }, { backgroundColor: color, shadowColor: color }]}
    />
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', gap: 2 },
  ring: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderWidth: 3 },
  name: { fontSize: 13, fontFamily: fonts.display },
  detail: { fontSize: 11, fontFamily: fonts.black },
  pod: { borderWidth: 3, borderRadius: 14, padding: 4, alignSelf: 'center' },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  badgeCard: { borderWidth: 2, borderRadius: 18, paddingVertical: 8, paddingHorizontal: 4, alignItems: 'center', gap: 6, minHeight: 124 },
  badge: { alignItems: 'center', justifyContent: 'center' },
  caption: { fontSize: 13, fontFamily: fonts.black, textAlign: 'center', lineHeight: 16 },
  clock: { alignSelf: 'stretch', alignItems: 'center', gap: 2, paddingHorizontal: 4 },
  track: { alignSelf: 'stretch', height: 5, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 5, borderRadius: 3 },
  clockText: { fontSize: 12, fontFamily: fonts.display },
  bar: {
    position: 'absolute',
    left: 24,
    right: 24,
    height: 6,
    borderRadius: 3,
    shadowOpacity: 0.8,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
});

/** Three dots that light up in turn: the opponent is thinking. */
export function ThinkingDots({ color }: { color: string }) {
  return (
    <View style={styles.dots}>
      {[0, 1, 2].map((i) => (
        <Dot key={i} delay={i * 220} color={color} />
      ))}
    </View>
  );
}

function Dot({ delay, color }: { delay: number; color: string }) {
  const o = useSharedValue(0.25);
  useEffect(() => {
    o.value = withDelay(
      delay,
      withRepeat(withSequence(withTiming(1, { duration: 330 }), withTiming(0.25, { duration: 330 })), -1),
    );
    return () => cancelAnimation(o);
  }, [delay, o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[styles.dot, { backgroundColor: color }, anim]} />;
}

/**
 * What's happening now, at a glance and always the same size: a round badge in the mover's
 * colour with a picture of the moment (a hand on your turn, dots while the opponent thinks,
 * seeds in hand while sowing, the result at the end), a short caption, and the online clock.
 */
export function StatusBadge({
  color,
  icon,
  caption,
  pulse,
  clock,
  width,
}: {
  color: string;
  icon: ReactNode;
  caption: string;
  /** Pulse the badge: it's the viewer's move. */
  pulse?: boolean;
  /** Seconds left on the online clock. */
  clock?: number | null;
  width: number;
}) {
  const t = useTheme();
  const size = Math.min(56, width - 16);
  const low = clock !== null && clock !== undefined && clock <= 10;
  return (
    <View
      style={[styles.badgeCard, { width, backgroundColor: 'rgba(13,8,32,0.8)', borderColor: color }]}
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={clock !== null && clock !== undefined ? `${caption}, ${clock}s` : caption}
    >
      <Pulse on={!!pulse} style={[styles.badge, { width: size, height: size, borderRadius: size / 2, backgroundColor: color }]}>
        {icon}
      </Pulse>
      <Text numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.caption, { color: t.text }]}>
        {caption}
      </Text>
      {clock !== null && clock !== undefined && (
        <View style={styles.clock}>
          <View style={[styles.track, { backgroundColor: t.border }]}>
            <View
              style={[
                styles.fill,
                { width: `${Math.min(100, (clock / 60) * 100)}%`, backgroundColor: low ? t.capture : color },
              ]}
            />
          </View>
          <Text style={[styles.clockText, { color: low ? t.capture : t.muted }]}>{clock}s</Text>
        </View>
      )}
    </View>
  );
}

const ARROW_TURN = { '→': '0deg', '▶': '0deg', '↓': '90deg', '←': '180deg', '◀': '180deg', '↑': '270deg' } as const;

/**
 * A bold, solid arrow drawn from shapes (arrow characters render thin, or as emoji on some
 * phones). Takes the same arrow characters the move labels use.
 */
export function DirArrow({ arrow, color, size = 40 }: { arrow: string; color: string; size?: number }) {
  const turn = ARROW_TURN[arrow as keyof typeof ARROW_TURN] ?? '0deg';
  const head = size * 0.36;
  return (
    <View
      style={{ width: size, height: size * 0.8, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: turn }] }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: size * 0.5, height: size * 0.22, borderRadius: size * 0.08, backgroundColor: color, marginRight: -1 }} />
        <View
          style={{
            width: 0,
            height: 0,
            borderTopWidth: head,
            borderBottomWidth: head,
            borderLeftWidth: head * 1.15,
            borderTopColor: 'transparent',
            borderBottomColor: 'transparent',
            borderLeftColor: color,
          }}
        />
      </View>
    </View>
  );
}
