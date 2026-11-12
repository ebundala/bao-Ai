import { Variant } from '@bao/engine';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { Frame } from '@/game/playback';
import type { VariantInfo } from '@/game/variants';
import { useBoardColors } from '@/online/account';
import { Pit } from './Pit';

interface Props {
  info: VariantInfo;
  variant: Variant<any>;
  frame: Frame;
  legalPits: Set<number>;
  selectedPit: number | null;
  /** Pits drawn with a square outline (Bao la Kiswahili nyumba still owned). */
  squarePits?: Set<number>;
  /** Rotate 180° so North's side is at the bottom (online play as North). */
  flip?: boolean;
  onPitPress: (pit: number) => void;
}

const BOARD_PADDING = 10;
const MAX_BOARD = 760;

export function Board({ info, variant, frame, legalPits, selectedPit, squarePits, flip, onPitPress }: Props) {
  const t = useBoardColors();
  const { width } = useWindowDimensions();
  const cols = info.rows[0]!.length + (info.stores ? 2 : 0);
  // Board padding + border, and store margins.
  const avail = Math.min(width - 32, MAX_BOARD) - BOARD_PADDING * 2 - 6 - (info.stores ? 8 : 0);
  const size = Math.floor(avail / cols);
  const isBao = info.id.startsWith('bao');
  const rows = flip ? info.rows.map((r) => r.slice().reverse()).reverse() : info.rows;
  const [leftStore, rightStore]: [0 | 1, 0 | 1] = flip ? [0, 1] : [1, 0];

  const store = (player: 0 | 1) => (
    <View style={[styles.store, { width: size, backgroundColor: t.pit, borderColor: t.pitRim }]}>
      <Text style={[styles.storeCount, { color: t.seed, fontSize: size / 3 }]}>{frame.stores[player]}</Text>
    </View>
  );

  return (
    <View style={[styles.board, { backgroundColor: t.wood, borderColor: t.woodEdge, padding: BOARD_PADDING }]}>
      {info.stores && store(leftStore)}
      <View>
        {rows.map((row, r) => (
          <View
            key={r}
            style={[
              styles.row,
              // Bao: a groove between the two players' halves.
              isBao && r === 2 && { borderTopWidth: 3, borderTopColor: t.woodEdge, marginTop: 4, paddingTop: 4 },
            ]}
          >
            {row.map((pit) => (
              <Pit
                key={pit}
                size={size}
                count={frame.pits[pit]!}
                legal={legalPits.has(pit)}
                selected={selectedPit === pit}
                active={frame.active === pit}
                captured={frame.captured === pit}
                square={squarePits?.has(pit)}
                label={`${variant.owner(pit) === 0 ? 'South' : 'North'} pit ${pit}`}
                onPress={legalPits.has(pit) ? () => onPitPress(pit) : undefined}
              />
            ))}
          </View>
        ))}
      </View>
      {info.stores && store(rightStore)}
    </View>
  );
}

const styles = StyleSheet.create({
  board: {
    flexDirection: 'row',
    alignItems: 'stretch',
    alignSelf: 'center',
    borderRadius: 18,
    borderWidth: 3,
  },
  row: { flexDirection: 'row' },
  store: {
    borderRadius: 999,
    borderWidth: 2,
    marginHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeCount: { fontWeight: '800', fontVariant: ['tabular-nums'] },
});
