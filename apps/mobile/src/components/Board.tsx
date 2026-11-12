import { baoBoard, Variant } from '@bao/engine';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { Frame } from '@/game/playback';
import type { VariantInfo } from '@/game/variants';
import { useTheme } from '@/theme';
import { Pit } from './Pit';

interface Props {
  info: VariantInfo;
  variant: Variant<any>;
  frame: Frame;
  legalPits: Set<number>;
  selectedPit: number | null;
  onPitPress: (pit: number) => void;
}

const BOARD_PADDING = 10;
const MAX_BOARD = 760;

export function Board({ info, variant, frame, legalPits, selectedPit, onPitPress }: Props) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const cols = info.rows[0]!.length + (info.stores ? 2 : 0);
  // Board padding + border, and store margins.
  const avail = Math.min(width - 32, MAX_BOARD) - BOARD_PADDING * 2 - 6 - (info.stores ? 8 : 0);
  const size = Math.floor(avail / cols);
  const isBao = info.id.startsWith('bao');
  // Only Bao la Kiswahili has a nyumba (house) pit.
  const nyumba = info.id === 'bao-kiswahili' ? new Set([baoBoard.nyumbaPit(0), baoBoard.nyumbaPit(1)]) : new Set<number>();

  const store = (player: 0 | 1) => (
    <View style={[styles.store, { width: size, backgroundColor: t.pit, borderColor: t.pitRim }]}>
      <Text style={[styles.storeCount, { color: t.seed, fontSize: size / 3 }]}>{frame.stores[player]}</Text>
    </View>
  );

  return (
    <View style={[styles.board, { backgroundColor: t.wood, borderColor: t.woodEdge, padding: BOARD_PADDING }]}>
      {info.stores && store(1)}
      <View>
        {info.rows.map((row, r) => (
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
                square={nyumba.has(pit)}
                label={`${variant.owner(pit) === 0 ? 'South' : 'North'} pit ${pit}`}
                onPress={legalPits.has(pit) ? () => onPitPress(pit) : undefined}
              />
            ))}
          </View>
        ))}
      </View>
      {info.stores && store(0)}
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
