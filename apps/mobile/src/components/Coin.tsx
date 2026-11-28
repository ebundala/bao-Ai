import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

const RIM = '#A86E12';
const FACE = '#F2BE3A';
const SHINE = '#FFE08A';
const MARK = '#C88A1C';

/**
 * A gold coin with a seed engraved on it, spinning about its vertical axis: one turn, then a
 * rest, so it catches the eye without distracting. Still when the player prefers less motion.
 */
export function Coin({ size = 22, spin = true }: { size?: number; spin?: boolean }) {
  const turn = useSharedValue(0);
  const reduce = useReducedMotion();
  const moving = spin && !reduce;

  useEffect(() => {
    if (!moving) {
      cancelAnimation(turn);
      turn.value = 0;
      return;
    }
    turn.value = withRepeat(
      withSequence(
        withTiming(360, { duration: 1100, easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.System }),
        withDelay(1600, withTiming(360, { duration: 0 })),
        withTiming(0, { duration: 0 }),
      ),
      -1,
    );
    return () => cancelAnimation(turn);
  }, [moving, turn]);

  const anim = useAnimatedStyle(() => ({
    transform: [{ perspective: size * 8 }, { rotateY: `${turn.value}deg` }],
  }));

  const inner = size * 0.74;
  return (
    <Animated.View style={[{ width: size, height: size }, anim]} accessible={false}>
      {/* Rim, face, a soft shine, and the seed in the middle (the same from both sides). */}
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: RIM,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: inner,
            height: inner,
            borderRadius: inner / 2,
            backgroundColor: FACE,
            borderWidth: Math.max(1, size * 0.05),
            borderColor: SHINE,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              width: inner * 0.42,
              height: inner * 0.32,
              borderRadius: inner * 0.2,
              backgroundColor: MARK,
            }}
          />
        </View>
      </View>
    </Animated.View>
  );
}
