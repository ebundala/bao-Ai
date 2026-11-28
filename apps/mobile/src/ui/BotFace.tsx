import type { Level } from '@bao/ai';
import Svg, { Path } from 'react-native-svg';

/**
 * The computer opponents as carved masks, one per level: Mwanafunzi (the learner), Fundi (the
 * craftsman) and Bingwa (the champion). Each wears its own mark on the brow.
 */
export const BOT_LOOK: Record<Level, { name: string; glow: string; mark: string; markColor: string }> = {
  easy: { name: 'Mwanafunzi', glow: '#3BD16F', mark: 'M22 14l10-6 10 6', markColor: '#7FF0A6' },
  medium: { name: 'Fundi', glow: '#FFB020', mark: 'M20 14l6-6 6 6 6-6 6 6', markColor: '#FFC93C' },
  hard: { name: 'Bingwa', glow: '#E4572E', mark: 'M18 16l4-9 5 6 5-8 5 8 5-6 4 9z', markColor: '#FFC93C' },
};

export function BotFace({ level, size = 48 }: { level: Level; size?: number }) {
  const look = BOT_LOOK[level];
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessible={false}>
      <Path
        d="M32 6c13 0 20 10 20 24 0 16-9 28-20 28S12 46 12 30C12 16 19 6 32 6z"
        fill="#8B5A2B"
        stroke="#3A1E08"
        strokeWidth={2.5}
      />
      <Path d="M18 22c4-3 9-4 14-4s10 1 14 4" fill="none" stroke="#3A1E08" strokeWidth={2} strokeLinecap="round" />
      <Path d="M20 30c2-3 7-3 9 0M35 30c2-3 7-3 9 0" fill="none" stroke="#FFF4E0" strokeWidth={3} strokeLinecap="round" />
      <Path d="M26 44c4 3 8 3 12 0" fill="none" stroke="#3A1E08" strokeWidth={2.5} strokeLinecap="round" />
      <Path d="M32 33v6" stroke="#3A1E08" strokeWidth={2} strokeLinecap="round" />
      <Path d={look.mark} fill="none" stroke={look.markColor} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
