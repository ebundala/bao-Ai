import { memo, useEffect } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useBoardColors } from '@/online/account';
import { fonts, useTheme } from '@/theme';
import { shade } from '@/ui/color';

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
  /**
   * Where the count sits, as shares of the pit's size: how far below the pit and how far in
   * from its right edge (negative: out past it). Full hand pits move it off their seeds.
   */
  countAt?: { drop: number; right: number };
  onPress?: () => void;
}

const MAX_DOTS = 12;

function PitView({ count, size, legal, selected, active, captured, square, label, countAt, onPress }: Props) {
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
            backgroundColor: shade(b.pit, -0.4),
            borderColor: ring,
            borderWidth: legal || selected || active || captured ? 3 : 2,
          },
          (legal || selected || captured) && { shadowColor: ring, shadowOpacity: 0.9, shadowRadius: selected ? 10 : 6, shadowOffset: { width: 0, height: 0 } },
        ]}
      >
        {/* The floor of the hollow, lit from above; the darker rim around it is the far wall. */}
        <View pointerEvents="none" style={[styles.floor, { borderRadius: square ? size * 0.12 : size / 2, backgroundColor: shade(b.pit, 0.1) }]}>
          {b.pitTexture && (
            <>
              <Image
                source={{ uri: b.pitTexture.url }}
                resizeMode={b.pitTexture.mode === 'tile' ? 'repeat' : 'cover'}
                style={[StyleSheet.absoluteFill, { opacity: b.pitTexture.opacity ?? 1 }]}
                accessible={false}
              />
              {/* The far wall's shadow falls across the top of the floor, so it still reads as a hollow. */}
              <LinearGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)', 'rgba(255,255,255,0.08)']} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
            </>
          )}
        </View>
        <SeedDots count={count} size={size} />
        {count > 0 && (
          <Text style={[styles.count, { color: b.seed, fontSize: Math.max(10, size / 5), bottom: -size * (countAt?.drop ?? 0.1), right: countAt ? size * countAt.right : 4 }]}>{count}</Text>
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
            borderBottomWidth: Math.max(1, dot * 0.22),
            borderRightWidth: Math.max(0.5, dot * 0.12),
          }}
        >
          {/* A polished glint. */}
          <View style={{ position: 'absolute', top: dot * 0.14, left: dot * 0.18, width: dot * 0.34, height: dot * 0.3, borderRadius: dot, backgroundColor: 'rgba(255,255,255,0.75)' }} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pit: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  floor: { position: 'absolute', top: '20%', left: '9%', right: '9%', bottom: '5%', overflow: 'hidden' },
  dots: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  // Sits low on the rim, below the seeds; a dark shadow keeps it readable over them.
  count: {
    position: 'absolute',
    fontFamily: fonts.display,
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowRadius: 4,
    textShadowOffset: { width: 0, height: 0 },
  },
});
