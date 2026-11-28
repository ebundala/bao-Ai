import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useBoardColors } from '@/online/account';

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
      <Text style={[styles.emoji, { fontSize: w * 0.8, lineHeight: w }, fromTop && styles.upsideDown]}>🤚</Text>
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
  emoji: {
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowRadius: 6,
    textShadowOffset: { width: 2, height: 4 },
  },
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
  badgeText: { fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
