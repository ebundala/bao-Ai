import { baoBoard, GameState, Move, Player, Variant } from '@bao/engine';
import * as Haptics from 'expo-haptics';
import { ReactNode, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Frame } from '@/game/playback';
import { moveLabel, VariantInfo } from '@/game/variants';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { Board } from './Board';

const tap = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
};

interface Props {
  info: VariantInfo;
  variant: Variant<any>;
  state: GameState;
  frame: Frame;
  /** Moves the viewer may make right now (empty when it's not their turn). */
  legalMoves: Move[];
  onPlay: (move: Move) => void;
  /** Player shown at the bottom of the screen. */
  bottom: Player;
  name: (p: Player) => string;
  status: string;
  /** Extra line under the status (notices, clocks, errors). */
  notice?: string | null;
  /** Buttons under the board. */
  toolbar: ReactNode;
}

export function GameView({ info, variant, state, frame, legalMoves, onPlay, bottom, name, status, notice, toolbar }: Props) {
  const t = useTheme();
  const tr = useT();
  const [selected, setSelected] = useState<number | null>(null);
  const flip = bottom === 1;
  const top: Player = bottom === 0 ? 1 : 0;
  const color = (p: Player) => (p === 0 ? t.south : t.north);

  // The nyumba keeps its square outline only while its owner still has it.
  const squarePits = useMemo(() => {
    const set = new Set<number>();
    if (info.id === 'bao-kiswahili') {
      for (const p of [0, 1] as const) if (state.meta[`nyumba${p}`]) set.add(baoBoard.nyumbaPit(p));
    }
    return set;
  }, [info.id, state.meta]);

  const legalPits = useMemo(() => new Set(legalMoves.map((m) => m.pit)), [legalMoves]);
  const options = selected === null ? [] : legalMoves.filter((m) => m.pit === selected);

  const play = (m: Move) => {
    tap();
    setSelected(null);
    onPlay(m);
  };

  const onPitPress = (pit: number) => {
    const moves = legalMoves.filter((m) => m.pit === pit);
    if (moves.length === 1) play(moves[0]!);
    else {
      tap();
      setSelected(pit === selected ? null : pit);
    }
  };

  const extra = (p: Player) =>
    info.stores
      ? ` · ${frame.stores[p]}`
      : info.stock && frame.stores[p] > 0
        ? ` · ${tr('game.inStore', { n: frame.stores[p] })}`
        : '';

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View
        style={[
          styles.status,
          { borderColor: state.winner !== null ? t.accent : color(state.toMove), backgroundColor: t.card },
        ]}
      >
        <Text style={[styles.statusText, { color: t.text }]} accessibilityLiveRegion="polite">
          {status}
        </Text>
      </View>

      {notice ? (
        <Text style={[styles.notice, { color: t.accent }]} accessibilityLiveRegion="polite">
          {notice}
        </Text>
      ) : null}

      <Text style={[styles.sideLabel, { color: color(top) }]}>
        {name(top)}
        {extra(top)}
      </Text>
      <Board
        info={info}
        variant={variant}
        frame={frame}
        legalPits={legalPits}
        selectedPit={selected}
        squarePits={squarePits}
        flip={flip}
        onPitPress={onPitPress}
      />
      <Text style={[styles.sideLabel, { color: color(bottom) }]}>
        {name(bottom)}
        {extra(bottom)}
      </Text>

      {options.length > 1 && (
        <View style={styles.options}>
          <Text style={{ color: t.muted }}>{tr('game.choose')}</Text>
          <View style={styles.optionRow}>
            {options.map((m, i) => (
              <Pressable
                key={i}
                accessibilityRole="button"
                onPress={() => play(m)}
                style={({ pressed }) => [styles.option, { backgroundColor: t.accent, opacity: pressed ? 0.7 : 1 }]}
              >
                <Text style={styles.optionText}>{moveLabel(m, state, flip)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      <View style={styles.toolbar}>{toolbar}</View>
    </ScrollView>
  );
}

export function ToolButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tool,
        { borderColor: t.border, backgroundColor: t.card, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}
    >
      <Text style={{ color: t.text, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12, alignItems: 'center' },
  status: {
    borderWidth: 2,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minWidth: 220,
    alignItems: 'center',
  },
  statusText: { fontSize: 17, fontWeight: '700' },
  notice: { fontSize: 14, fontWeight: '700', textAlign: 'center' },
  sideLabel: { fontSize: 15, fontWeight: '800' },
  options: { alignItems: 'center', gap: 8 },
  optionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  option: { borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10, minHeight: 44, justifyContent: 'center' },
  optionText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, marginTop: 8 },
  tool: {
    borderWidth: 2,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
  },
});
