import type { TextStyle, ViewStyle } from 'react-native';

/**
 * The one drop shadow everything sits on, so pieces look lifted off the night sky alike.
 * `boxShadow` draws on both platforms and, unlike Android's `elevation`, doesn't change which
 * sibling draws on top (a button's lip would otherwise cover its face).
 */
export const drop: ViewStyle = { boxShadow: '0px 8px 14px rgba(0, 0, 0, 0.7)' };

/** The same shadow, smaller, for text laid straight on the backdrop. */
export const textDrop: TextStyle = {
  textShadowColor: 'rgba(0, 0, 0, 0.75)',
  textShadowOffset: { width: 0, height: 2 },
  textShadowRadius: 4,
};
