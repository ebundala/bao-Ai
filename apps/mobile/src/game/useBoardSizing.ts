import { useWindowDimensions } from 'react-native';
import { pitSizeFor } from './boardLayout';
import type { VariantInfo } from './variants';

export { BOARD_PADDING } from './boardLayout';

/** Below this pit size a portrait screen turns the game sideways. */
const CRAMPED = 56;

/**
 * Board size for the current window, and whether the game should be turned 90°:
 * on a tall phone screen the board would be cramped, so the game is laid out like a
 * landscape screen and turned to be read with the phone held sideways.
 */
export function useBoardSizing(info: VariantInfo): { turned: boolean; size: number } {
  const { width, height } = useWindowDimensions();
  const size = pitSizeFor(info, width - 32);
  return { turned: height > width && size < CRAMPED, size };
}
