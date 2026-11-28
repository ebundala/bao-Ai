import { Variant } from '@bao/engine';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import { boardLayout, pitCenter } from '@/game/boardLayout';
import { BOARD_PADDING, useBoardSizing } from '@/game/useBoardSizing';
import type { Frame } from '@/game/playback';
import type { VariantInfo } from '@/game/variants';
import { useBoardColors } from '@/online/account';
import { fonts } from '@/theme';
import { shade } from '@/ui/color';
import { Pit, SeedDots } from './Pit';
import { SowingHand } from './SowingHand';

interface Props {
  info: VariantInfo;
  variant: Variant<any>;
  frame: Frame;
  legalPits: Set<number>;
  selectedPit: number | null;
  /** Pits drawn with a square outline (Bao la Kiswahili nyumba still owned). */
  squarePits?: Set<number>;
  /** Rotate 180° so North's side is nearest the viewer (online play as North). */
  flip?: boolean;
  /** Pit size in px; defaults to what fits the window width. */
  size?: number;
  onPitPress: (pit: number) => void;
}

export function Board({ info, variant, frame, legalPits, selectedPit, squarePits, flip, size: fixedSize, onPitPress }: Props) {
  const t = useBoardColors();
  const fitted = useBoardSizing(info).size;
  const size = fixedSize ?? fitted;
  const layout = boardLayout(info, !!flip);
  const target = frame.active !== null ? { pit: frame.active } : frame.store !== null ? { store: frame.store } : null;
  const handAt = target ? pitCenter(info, layout, size, target) : null;

  const store = (player: 0 | 1) => (
    <View
      style={[
        styles.store,
        { width: size, marginHorizontal: 2 },
        { backgroundColor: shade(t.pit, -0.4), borderColor: t.pitRim },
      ]}
      accessibilityLabel={`${player === 0 ? 'South' : 'North'} store, ${frame.stores[player]} seeds`}
    >
      <View pointerEvents="none" style={[styles.storeFloor, { borderRadius: size / 2, backgroundColor: shade(t.pit, 0.1) }]} />
      <SeedDots count={frame.stores[player]} size={size} max={24} width={size * 0.7} />
      {frame.stores[player] > 0 && (
        <Text style={[styles.storeCount, { color: t.seed, fontSize: Math.max(11, size / 4) }]}>{frame.stores[player]}</Text>
      )}
    </View>
  );

  const groove = { borderColor: t.woodEdge };
  const pit = (p: number) => (
    <Pit
      key={p}
      size={size}
      count={frame.pits[p]!}
      legal={legalPits.has(p)}
      selected={selectedPit === p}
      active={frame.active === p}
      captured={frame.captured === p}
      square={squarePits?.has(p)}
      label={`${variant.owner(p) === 0 ? 'South' : 'North'} pit ${p}`}
      onPress={legalPits.has(p) ? () => onPitPress(p) : undefined}
    />
  );

  const hand = (
    <SowingHand
      target={handAt}
      hand={frame.hand}
      size={size}
      ms={frame.ms}
      step={frame}
      fromTop={frame.mover === (flip ? 0 : 1)}
    />
  );

  return (
    <View
      style={[
        styles.board,
        { flexDirection: 'row', backgroundColor: t.wood, borderColor: t.woodEdge, padding: BOARD_PADDING },
      ]}
    >
      {/* The board's carved edge below it, then the wood: lit from above, with a fine grain. */}
      <View pointerEvents="none" style={[styles.lip, { backgroundColor: shade(t.woodEdge, -0.35) }]} />
      <LinearGradient
        pointerEvents="none"
        colors={[shade(t.wood, 0.14), t.wood, shade(t.wood, -0.18)]}
        style={styles.wood}
      />
      <View pointerEvents="none" style={styles.grain}>
        {Array.from({ length: 7 }, (_, i) => (
          <View key={i} style={[styles.grainLine, { top: `${8 + i * 14}%`, backgroundColor: shade(t.woodEdge, -0.1) }]} />
        ))}
      </View>
      {info.stores && store(layout.firstStore)}
      <View>
        {layout.grid.map((row, r) => (
          <View
            key={r}
            style={[
              styles.row,
              // Bao: a groove between the two players' halves.
              layout.divider === r && [styles.grooveRow, groove],
            ]}
          >
            {row.map(pit)}
          </View>
        ))}
      </View>
      {info.stores && store(layout.lastStore)}
      {hand}
    </View>
  );
}

const styles = StyleSheet.create({
  board: {
    alignItems: 'stretch',
    alignSelf: 'center',
    borderRadius: 22,
    borderWidth: 3,
    shadowColor: '#000',
    shadowOpacity: 0.55,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 14 },
    elevation: 10,
  },
  lip: { position: 'absolute', left: -3, right: -3, top: 6, bottom: -9, borderRadius: 22 },
  wood: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 19 },
  grain: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 19, overflow: 'hidden', opacity: 0.18 },
  grainLine: { position: 'absolute', left: 0, right: 0, height: 1.5 },
  storeFloor: { position: 'absolute', top: '10%', left: '9%', right: '9%', bottom: '3%' },
  row: { flexDirection: 'row' },
  grooveRow: { borderTopWidth: 3, marginTop: 4, paddingTop: 4 },
  store: {
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeCount: {
    position: 'absolute',
    bottom: 6,
    fontFamily: fonts.display,
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 0 },
  },
});
