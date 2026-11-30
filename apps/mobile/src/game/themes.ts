import type { ThemeId } from '@bao/engine';

export interface BoardColors {
  wood: string;
  woodEdge: string;
  pit: string;
  pitRim: string;
  seed: string;
  seedShade: string;
}

/** Board looks sold in the shop (prices are in @bao/engine THEMES). */
export const BOARD_COLORS: Record<ThemeId, BoardColors> = {
  classic: { wood: '#9A6532', woodEdge: '#6E441E', pit: '#5A3517', pitRim: '#3F240E', seed: '#F3E6C4', seedShade: '#C9B48A' },
  savanna: { wood: '#C8A165', woodEdge: '#8C6A35', pit: '#7A5A2E', pitRim: '#5A4020', seed: '#FFF4D6', seedShade: '#D9C49A' },
  ebony: { wood: '#2B2420', woodEdge: '#15110E', pit: '#120E0B', pitRim: '#3A302A', seed: '#E8D9B0', seedShade: '#B9A77A' },
  ocean: { wood: '#1F6F8B', woodEdge: '#144B5E', pit: '#0F3D4C', pitRim: '#0A2A35', seed: '#F7F1E3', seedShade: '#D8CDB5' },
  gold: { wood: '#7A1F1F', woodEdge: '#4E1010', pit: '#3B0C0C', pitRim: '#D4AF37', seed: '#F5D76E', seedShade: '#B8962E' },
  // Bao Pro's board: the app's night sky, with moonlit gold seeds.
  baobab: { wood: '#3A2362', woodEdge: '#22133D', pit: '#1A0F33', pitRim: '#FFC93C', seed: '#FFE08A', seedShade: '#C9962E' },
};
