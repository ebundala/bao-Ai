import type { BoardLook } from '@bao/engine';
import { LinearGradient } from 'expo-linear-gradient';
import { memo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { shade } from '@/ui/color';

/**
 * A board's wood, filling its parent (which sets the shape and border): the wood colour lit
 * from above, then the board's texture if it has one, then light and shade again over the
 * texture so a flat image still reads as a carved, lit surface. Boards without a texture get
 * a fine painted grain (`grain`) instead.
 */
export const WoodSurface = memo(function WoodSurface({ look, radius, grain }: { look: BoardLook; radius: number; grain?: boolean }) {
  const texture = look.texture;
  const round = { borderRadius: radius };
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, round, styles.clip]}>
      <LinearGradient colors={[shade(look.wood, 0.14), look.wood, shade(look.wood, -0.18)]} style={StyleSheet.absoluteFill} />
      {texture ? (
        <>
          <Image
            source={{ uri: texture.url }}
            resizeMode={texture.mode === 'tile' ? 'repeat' : 'cover'}
            style={[StyleSheet.absoluteFill, { opacity: texture.opacity ?? 1 }]}
            accessible={false}
          />
          <LinearGradient colors={['rgba(255,255,255,0.12)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.22)']} style={StyleSheet.absoluteFill} />
        </>
      ) : (
        grain && (
          <View style={styles.grain}>
            {Array.from({ length: 7 }, (_, i) => (
              <View key={i} style={[styles.grainLine, { top: `${8 + i * 14}%`, backgroundColor: shade(look.woodEdge, -0.1) }]} />
            ))}
          </View>
        )
      )}
    </View>
  );
});

/** Starts downloading board textures, so they're ready (and cached) before a board shows. */
export function prefetchTextures(looks: BoardLook[]) {
  for (const look of looks)
    for (const texture of [look.texture, look.pitTexture]) if (texture) Image.prefetch(texture.url).catch(() => {});
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  grain: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.18 },
  grainLine: { position: 'absolute', left: 0, right: 0, height: 1.5 },
});
