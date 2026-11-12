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
  const dot = Math.max(5, Math.round(size / 7));
  const shown = Math.min(count, MAX_DOTS);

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
        <View style={[styles.dots, { width: size * 0.66, gap: 2 }]}>
          {Array.from({ length: shown }, (_, i) => (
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
        {count > 0 && (
          <Text style={[styles.count, { color: b.seed, fontSize: Math.max(10, size / 5) }]}>{count}</Text>
        )}
      </Animated.View>
    </Pressable>
  );
}

export const Pit = memo(PitView);

const styles = StyleSheet.create({
  pit: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  count: { position: 'absolute', bottom: 2, right: 6, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
