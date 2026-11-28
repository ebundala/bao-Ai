import { memo, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useBoardColors } from '@/online/account';
import { useTheme } from '@/theme';

interface Props {
  count: number;
  size: number;
  legal?: boolean;
  selected?: boolean;
  active?: boolean;
  captured?: boolean;
  /** Bao nyumba (house) pits get a square outline. */
  square?: boolean;
  label?: string;
  onPress?: () => void;
}

const MAX_DOTS = 12;

function PitView({ count, size, legal, selected, active, captured, square, label, onPress }: Props) {
  const t = useTheme();
  const b = useBoardColors();
  const scale = useSharedValue(1);

  useEffect(() => {
    if (active) scale.value = withSequence(withTiming(1.12, { duration: 70 }), withTiming(1, { duration: 110 }));
  }, [active, count, scale]);

  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const ring = captured ? t.capture : active ? t.active : selected ? t.active : legal ? t.legal : b.pitRim;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label ?? 'Pit'}, ${count} seeds${legal ? ', playable' : ''}`}
      style={{ width: size, height: size, padding: 2 }}
    >
      <Animated.View
        style={[
          styles.pit,
          anim,
          {
            borderRadius: square ? size * 0.18 : size / 2,
            backgroundColor: b.pit,
            borderColor: ring,
            borderWidth: legal || selected || active || captured ? 3 : 2,
          },
        ]}
      >
        <SeedDots count={count} size={size} />
        {count > 0 && (
          <Text style={[styles.count, { color: b.seed, fontSize: Math.max(10, size / 5) }]}>{count}</Text>
        )}
      </Animated.View>
    </Pressable>
  );
}

export const Pit = memo(PitView);

/** The seeds drawn in a pit or store (up to `max`; the number shows the full count). */
export function SeedDots({ count, size, max = MAX_DOTS, width }: { count: number; size: number; max?: number; width?: number }) {
  const b = useBoardColors();
  const dot = Math.max(5, Math.round(size / 7));
  return (
    <View style={[styles.dots, { width: width ?? size * 0.66, gap: 2 }]}>
      {Array.from({ length: Math.min(count, max) }, (_, i) => (
        <View
          key={i}
          style={{
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            backgroundColor: b.seed,
            borderColor: b.seedShade,
            borderWidth: StyleSheet.hairlineWidth,
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pit: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  // A dark shadow keeps the number readable over a full pit.
  count: {
    position: 'absolute',
    bottom: 2,
    right: 6,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 0 },
  },
});
