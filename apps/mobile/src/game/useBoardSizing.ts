import { Platform, useWindowDimensions } from 'react-native';
import { pitSizeFor } from './boardLayout';
import type { VariantInfo } from './variants';

export { BOARD_PADDING } from './boardLayout';

/** Below this pit size a portrait screen turns the game sideways. */
const CRAMPED = 56;

/**
 * Board size for the current window, and whether the game is played sideways:
 * - `turned`: the board would be cramped across the screen's short side, so the game uses
 *   its landscape layout. On a phone the game screen then locks to landscape (see GameView),
 *   so the OS turns everything with it: status bar, dialogs and the keyboard.
 * - `rotate`: the window is still portrait (web, or the moment before the phone turns), so
 *   the landscape layout is drawn rotated 90° inside it.
 */
export function useBoardSizing(info: VariantInfo): { turned: boolean; rotate: boolean; size: number } {
  const { width, height } = useWindowDimensions();
  const size = pitSizeFor(info, width - 32);
  const turned = isTurned(info, width, height);
  return { turned, rotate: turned && height > width, size };
}

/**
 * Whether the game is played sideways in a width × height window. The navigator asks this
 * when opening a game, so the screen turns as it opens rather than after the board is drawn.
 */
export function isTurned(info: VariantInfo, width: number, height: number): boolean {
  // Phones can rotate the screen, so judge them by their short side; elsewhere (web) by the window.
  const short = Platform.OS === 'web' ? width : Math.min(width, height);
  return (Platform.OS === 'web' ? height > width : true) && pitSizeFor(info, short - 32) < CRAMPED;
}
