import { useColorScheme } from 'react-native';

const shared = {
  wood: '#9A6532',
  woodEdge: '#6E441E',
  pit: '#5A3517',
  pitRim: '#3F240E',
  seed: '#F3E6C4',
  seedShade: '#C9B48A',
  legal: '#F2B544',
  active: '#FFE08A',
  capture: '#E0583B',
  south: '#2F8F6B',
  north: '#C2553A',
};

const light = {
  ...shared,
  bg: '#F6EFE3',
  card: '#FFFFFF',
  text: '#2A1C10',
  muted: '#7A6650',
  border: '#E3D6C2',
  accent: '#B5651D',
};

const dark: typeof light = {
  ...shared,
  bg: '#17110C',
  card: '#241B14',
  text: '#F3EADB',
  muted: '#B09A80',
  border: '#3A2D21',
  accent: '#E3A04F',
};

export type Theme = typeof light;
export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);
