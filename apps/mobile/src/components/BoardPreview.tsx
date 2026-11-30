import { baoBoard, getVariant, VariantId } from '@bao/engine';
import { memo, useMemo } from 'react';
import { restFrame } from '@/game/useAnimator';
import { variantInfo } from '@/game/variants';
import { Board } from './Board';

const NO_PITS = new Set<number>();
const noop = () => {};

/**
 * A game's starting position, drawn with the real board (in the equipped board's colours) and
 * not interactive. `size` is the pit size; it defaults to what fits the window.
 */
export const BoardPreview = memo(function BoardPreview({ id, size }: { id: VariantId; size?: number }) {
  const variant = useMemo(() => getVariant(id), [id]);
  const frame = useMemo(() => restFrame(variant.initialState()), [variant]);
  const squares = useMemo(
    () => (id === 'bao-kiswahili' ? new Set([baoBoard.nyumbaPit(0), baoBoard.nyumbaPit(1)]) : NO_PITS),
    [id],
  );
  return (
    <Board
      info={variantInfo(id)}
      variant={variant}
      frame={frame}
      legalPits={NO_PITS}
      selectedPit={null}
      squarePits={squares}
      size={size}
      onPitPress={noop}
    />
  );
});
