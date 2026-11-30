import { useEffect } from 'react';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Ellipse, Path } from 'react-native-svg';

const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);

/** Meridians, evenly spaced around the axis; three read as a globe without clutter. */
const MERIDIANS = [0, 1, 2];
const R = 9;
/** One full turn of the globe, by default. */
const TURN_MS = 7000;

/** One meridian: seen from the side it's an ellipse whose width follows the turn. */
function Meridian({ turn, offset, color, stroke }: { turn: { value: number }; offset: number; color: string; stroke: number }) {
  const props = useAnimatedProps(() => {
    const angle = (turn.value + offset) * Math.PI;
    return { rx: Math.max(0.01, R * Math.abs(Math.sin(angle))) };
  });
  return <AnimatedEllipse animatedProps={props} cx={12} cy={12} ry={R} fill="none" stroke={color} strokeWidth={stroke} />;
}

/**
 * The globe icon, turning on its axis: the outline and equator stay put while the meridians
 * sweep across. Draws like Icon's `globe` (24×24 grid); still when the player prefers less motion.
 */
export function SpinningGlobe({
  size = 24,
  color = '#FFF4E0',
  stroke = 2.6,
  turnMs = TURN_MS,
}: {
  size?: number;
  color?: string;
  stroke?: number;
  turnMs?: number;
}) {
  const turn = useSharedValue(0);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (reduce) {
      cancelAnimation(turn);
      turn.value = 1 / 6; // the static icon's look: meridians a third of the way round
      return;
    }
    // 0→1 is half a turn; meridians repeat every half turn, so the loop is seamless.
    turn.value = 0;
    turn.value = withRepeat(
      withTiming(1, { duration: turnMs / 2, easing: Easing.linear, reduceMotion: ReduceMotion.System }),
      -1,
      false,
    );
    return () => cancelAnimation(turn);
  }, [reduce, turn, turnMs]);

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false} pointerEvents="none">
      {MERIDIANS.map((i) => (
        <Meridian key={i} turn={turn} offset={i / MERIDIANS.length} color={color} stroke={stroke} />
      ))}
      <Path d="M3 12h18" stroke={color} strokeWidth={stroke} strokeLinecap="round" />
      <Ellipse cx={12} cy={12} rx={R} ry={R} fill="none" stroke={color} strokeWidth={stroke} />
    </Svg>
  );
}
