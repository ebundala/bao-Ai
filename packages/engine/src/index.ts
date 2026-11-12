import { kalah } from './variants/kalah';
import { oware } from './variants/oware';
import { baoKujifunza } from './variants/bao/kujifunza';
import type { Variant, VariantId } from './types';

export * from './types';
export { other, sameMove } from './util';
export { kalah, oware, baoKujifunza };
export * as baoBoard from './variants/bao/core';

/** All playable variants. Bao la Kiswahili is added in milestone M3. */
export const variants: Partial<Record<VariantId, Variant<any>>> = {
  kalah,
  oware,
  'bao-kujifunza': baoKujifunza,
};

export function getVariant(id: VariantId): Variant<any> {
  const v = variants[id];
  if (!v) throw new Error(`Unknown or unsupported variant: ${id}`);
  return v;
}
