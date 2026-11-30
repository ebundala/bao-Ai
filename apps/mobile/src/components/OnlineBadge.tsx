import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SpinningGlobe } from './SpinningGlobe';

/** One ripple cycle; two rings, half a cycle apart, so there's always one going out. */
const RIPPLE_MS = 2200;

function Ripple({ t, size, color }: { t: SharedValue<number>; size: number; color: string }) {
  const style = useAnimatedStyle(() => ({
    opacity: 0.7 * (1 - t.value),
    transform: [{ scale: 1 + t.value * 0.9 }],
  }));
  return <Animated.View pointerEvents="none" style={[styles.ring, { width: size, height: size, borderRadius: size / 2, borderColor: color }, style]} />;
}

/**
 * The Play online icon: a turning globe on a bright disc with "live" rings pulsing out of it,
 * so the way to play other people catches the eye. Still when the player prefers less motion.
 */
export function OnlineBadge({ size = 44, color = '#FFF4E0' }: { size?: number; color?: string }) {
  const reduce = useReducedMotion();
  const a = useSharedValue(0);
  const b = useSharedValue(0);

  useEffect(() => {
    if (reduce) {
      cancelAnimation(a);
      cancelAnimation(b);
      a.value = 1;
      b.value = 1;
      return;
    }
    const ripple = () =>
      withRepeat(withTiming(1, { duration: RIPPLE_MS, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System }), -1, false);
    a.value = 0;
    b.value = 0;
    a.value = ripple();
    b.value = withDelay(RIPPLE_MS / 2, ripple());
    return () => {
      cancelAnimation(a);
      cancelAnimation(b);
    };
  }, [reduce, a, b]);

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Ripple t={a} size={size} color={color} />
      <Ripple t={b} size={size} color={color} />
      <View style={[styles.disc, { width: size, height: size, borderRadius: size / 2 }]}>
        <SpinningGlobe size={size * 0.68} color={color} stroke={2.4} turnMs={4000} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', borderWidth: 2.5 },
  disc: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#5B9BFF',
    borderWidth: 2,
    borderColor: '#0E1F4A',
    borderBottomWidth: 4,
    borderBottomColor: '#173375',
  },
});
