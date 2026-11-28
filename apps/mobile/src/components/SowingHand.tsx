import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Ellipse, Rect } from 'react-native-svg';
import { useBoardColors } from '@/online/account';
import { fonts } from '@/theme';

const SKIN = '#B97A45';
const SKIN_DARK = '#3A1E08';

/** An open hand, palm down, fingers pointing up the board (drawn, so it looks the same everywhere). */
function HandArt({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Ellipse cx={25} cy={44} rx={12} ry={3} fill="rgba(0,0,0,0.35)" />
      <Rect x={11} y={8} width={6.5} height={22} rx={3.25} fill={SKIN} stroke={SKIN_DARK} strokeWidth={1.8} />
      <Rect x={18} y={3} width={6.5} height={26} rx={3.25} fill={SKIN} stroke={SKIN_DARK} strokeWidth={1.8} />
      <Rect x={25} y={4} width={6.5} height={25} rx={3.25} fill={SKIN} stroke={SKIN_DARK} strokeWidth={1.8} />
      <Rect x={32} y={9} width={6} height={21} rx={3} fill={SKIN} stroke={SKIN_DARK} strokeWidth={1.8} />
      <Rect x={3} y={20} width={6.5} height={15} rx={3.25} fill={SKIN} stroke={SKIN_DARK} strokeWidth={1.8} transform="rotate(-38 6 27)" />
      <Rect x={10} y={20} width={29} height={21} rx={10} fill={SKIN} stroke={SKIN_DARK} strokeWidth={1.8} />
      <Rect x={14} y={23} width={14} height={5} rx={2.5} fill="rgba(255,255,255,0.22)" />
    </Svg>
  );
}

interface Props {
  /** Centre of the pit or store the hand is over; null hides the hand. */
  target: { x: number; y: number } | null;
  /** Seeds in hand, shown in a badge. */
  hand: number;
  /** Pit size, which the hand is scaled to. */
  size: number;
  /** How long this step shows, so the hand arrives in time. */
  ms: number;
  /** Changes every step, so the hand dips even when it stays over the same pit. */
  step: unknown;
  /** The player across the board: their hand reaches in from the top, upside down. */
  fromTop?: boolean;
}

/** A hand that glides from pit to pit while a move is sown, dipping as it drops each seed. */
export function SowingHand({ target, hand, size, ms, step, fromTop = false }: Props) {
  const b = useBoardColors();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const opacity = useSharedValue(0);
  const dip = useSharedValue(1);
  const shown = useRef(false);
  const w = Math.round(size * 0.95);

  useEffect(() => {
    if (!target) {
      opacity.value = withTiming(0, { duration: 440 });
      shown.current = false;
      return;
    }
    // Glide, then dip to drop the seed, all within the step so each seed is clearly placed.
    const travel = Math.max(100, Math.min(600, ms * 0.5));
    const down = Math.min(140, ms * 0.2);
    const up = Math.min(180, ms * 0.25);
    if (!shown.current) {
      // Appear over the first pit rather than sliding in from wherever it last was.
      x.value = target.x;
      y.value = target.y;
      opacity.value = withTiming(1, { duration: 240 });
      shown.current = true;
    } else {
      x.value = withTiming(target.x, { duration: travel });
      y.value = withTiming(target.y, { duration: travel });
    }
    dip.value = withSequence(
      withTiming(1, { duration: travel }),
      withTiming(0.82, { duration: down }),
      withTiming(1, { duration: up }),
    );
  }, [target?.x, target?.y, step]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fingertips over the pit's centre, the hand reaching in from its owner's side of the board.
  const dx = fromTop ? -w * 0.55 : -w * 0.45;
  const dy = fromTop ? -w * 0.7 : -w * 0.3;
  const anim = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: x.value + dx }, { translateY: y.value + dy }, { scale: dip.value }],
  }));

  return (
    <Animated.View pointerEvents="none" style={[styles.hand, { width: w, height: w }, anim]}>
      <View style={fromTop && styles.upsideDown}>
        <HandArt size={w} />
      </View>
      {hand > 0 && (
        <View style={[styles.badge, { backgroundColor: b.seed, borderColor: b.woodEdge }]}>
          <Text style={[styles.badgeText, { color: b.woodEdge }]}>{hand}</Text>
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  hand: { position: 'absolute', left: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
  upsideDown: { transform: [{ rotate: '180deg' }] },
  badge: {
    position: 'absolute',
    right: -4,
    top: -2,
    minWidth: 24,
    height: 24,
    paddingHorizontal: 5,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 14, fontFamily: fonts.display },
});
