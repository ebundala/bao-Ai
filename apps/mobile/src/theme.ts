// Bao's look: night under the baobab. One palette for every screen (the game world is always
// at dusk), so there is no light/dark split. Board colors (wood, pits, seeds) come from the
// equipped board: see game/themes.ts.

const night = {
  // Moves on the board.
  legal: '#FFC93C',
  active: '#FFE08A',
  capture: '#E4572E',
  // You (gold) and your opponent (clay red). South/North keep their names for the board code.
  south: '#FFC93C',
  north: '#E4572E',

  bg: '#1B1238',
  bgDeep: '#120B2A',
  card: '#24143F',
  cardHi: '#352058',
  text: '#FFF4E0',
  muted: '#C9B8E8',
  border: '#4B2C78',
  accent: '#FFC93C',
  /** Text on gold. */
  accentInk: '#4A2300',
  good: '#3BD16F',
  danger: '#FF9A7A',
  teal: '#5EE6D6',
};

export type Theme = typeof night;
export const useTheme = (): Theme => night;

/** Font families, loaded in the root layout. Display is for titles, numbers and big buttons. */
export const fonts = {
  display: 'LilitaOne_400Regular',
  body: 'Nunito_700Bold',
  bold: 'Nunito_800ExtraBold',
  black: 'Nunito_900Black',
} as const;
