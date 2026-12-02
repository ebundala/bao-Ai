import { kalah } from './variants/kalah';
import { oware } from './variants/oware';
import { baoKujifunza } from './variants/bao/kujifunza';
import { baoKiswahili, nyumbaWorks } from './variants/bao/kiswahili';
import type { Variant, VariantId } from './types';

export * from './types';
export * from './protocol';
export * from './settings';
export * from './announcements';
export * from './playback';
export { other, sameMove } from './util';
export { kalah, oware, baoKujifunza, baoKiswahili, nyumbaWorks };
export * as baoBoard from './variants/bao/core';

/** All playable variants. */
export const variants: Record<VariantId, Variant<any>> = {
  kalah,
  oware,
  'bao-kujifunza': baoKujifunza,
  'bao-kiswahili': baoKiswahili,
};

export function getVariant(id: VariantId): Variant<any> {
  const v = variants[id];
  if (!v) throw new Error(`Unknown or unsupported variant: ${id}`);
  return v;
}
