import type { Level } from '@bao/ai';
import { baoBoard, Move, VariantId } from '@bao/engine';
import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Board } from '@/components/Board';
import { moveLabel, VARIANTS, variantInfo } from '@/game/variants';
import { AI_PLAYER, Opponent, useLocalGame } from '@/game/useLocalGame';
import { useTheme } from '@/theme';

const tap = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
};

export default function GameScreen() {
  const t = useTheme();
  const params = useLocalSearchParams<{ variant: string; opponent?: string }>();
  const variantId = (VARIANTS.some((v) => v.id === params.variant) ? params.variant : 'kalah') as VariantId;
  const opponent: Opponent = useMemo(
    () => (params.opponent === 'local' ? { kind: 'local' } : { kind: 'ai', level: (params.opponent as Level) ?? 'medium' }),
    [params.opponent],
  );
  const info = variantInfo(variantId);
  const game = useLocalGame(variantId, opponent);
  const { state, frame, legalMoves, isAiTurn, animating } = game;
  const [selected, setSelected] = useState<number | null>(null);

  // The nyumba keeps its square outline only while its owner still has it.
  const squarePits = useMemo(() => {
    const set = new Set<number>();
    if (variantId === 'bao-kiswahili') {
      for (const p of [0, 1] as const) if (state.meta[`nyumba${p}`]) set.add(baoBoard.nyumbaPit(p));
    }
    return set;
  }, [variantId, state.meta]);

  const legalPits = useMemo(() => new Set(legalMoves.map((m) => m.pit)), [legalMoves]);
  const options = selected === null ? [] : legalMoves.filter((m) => m.pit === selected);

  const onPitPress = (pit: number) => {
    tap();
    const moves = legalMoves.filter((m) => m.pit === pit);
    if (moves.length === 1) {
      setSelected(null);
      game.play(moves[0]!);
    } else {
      setSelected(pit === selected ? null : pit);
    }
  };

  const choose = (m: Move) => {
    tap();
    setSelected(null);
    game.play(m);
  };

  const name = (p: 0 | 1) => (opponent.kind === 'ai' ? (p === AI_PLAYER ? 'Computer' : 'You') : p === 0 ? 'South' : 'North');
  let status: string;
  if (state.winner !== null && !animating) {
    status =
      state.winner === 'draw'
        ? 'Draw!'
        : opponent.kind === 'ai'
          ? state.winner === AI_PLAYER
            ? 'The computer wins'
            : 'You win!'
          : `${name(state.winner)} wins!`;
  } else if (animating) {
    status = frame.hand > 0 ? `Sowing… ${frame.hand} in hand` : 'Sowing…';
  } else if (isAiTurn) {
    status = 'Computer is thinking…';
  } else {
    status = opponent.kind === 'ai' ? 'Your turn' : `${name(state.toMove)} to move`;
  }

  const sideColor = state.toMove === 0 ? t.south : t.north;
  const extra = (p: 0 | 1) =>
    info.stores ? ` · ${frame.stores[p]}` : info.stock && frame.stores[p] > 0 ? ` · ${frame.stores[p]} in store` : '';

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: info.title }} />

      <View style={[styles.status, { borderColor: state.winner !== null ? t.accent : sideColor, backgroundColor: t.card }]}>
        <Text style={[styles.statusText, { color: t.text }]} accessibilityLiveRegion="polite">
          {status}
        </Text>
      </View>

      {game.notice && !animating && (
        <Text style={[styles.notice, { color: t.accent }]} accessibilityLiveRegion="polite">
          {game.notice}
        </Text>
      )}

      <Text style={[styles.sideLabel, { color: t.north }]}>
        {name(1)}
        {extra(1)}
      </Text>
      <Board
        info={info}
        variant={game.variant}
        frame={frame}
        legalPits={legalPits}
        selectedPit={selected}
        squarePits={squarePits}
        onPitPress={onPitPress}
      />
      <Text style={[styles.sideLabel, { color: t.south }]}>
        {name(0)}
        {extra(0)}
      </Text>

      {options.length > 1 && (
        <View style={styles.options}>
          <Text style={{ color: t.muted }}>Choose how to play this pit</Text>
          <View style={styles.optionRow}>
            {options.map((m, i) => (
              <Pressable
                key={i}
                accessibilityRole="button"
                onPress={() => choose(m)}
                style={({ pressed }) => [styles.option, { backgroundColor: t.accent, opacity: pressed ? 0.7 : 1 }]}
              >
                <Text style={styles.optionText}>{moveLabel(m, state)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      <View style={styles.toolbar}>
        <ToolButton label="Undo" disabled={!game.canUndo} onPress={game.undo} />
        <ToolButton label="New game" onPress={() => { setSelected(null); game.restart(); }} />
      </View>
    </ScrollView>
  );
}

function ToolButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.tool, { borderColor: t.border, backgroundColor: t.card, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}
    >
      <Text style={{ color: t.text, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12, alignItems: 'center' },
  status: { borderWidth: 2, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16, minWidth: 220, alignItems: 'center' },
  statusText: { fontSize: 17, fontWeight: '700' },
  sideLabel: { fontSize: 15, fontWeight: '800' },
  notice: { fontSize: 14, fontWeight: '700', textAlign: 'center' },
  options: { alignItems: 'center', gap: 8 },
  optionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  option: { borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10, minHeight: 44, justifyContent: 'center' },
  optionText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  toolbar: { flexDirection: 'row', gap: 12, marginTop: 8 },
  tool: { borderWidth: 2, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 10, minHeight: 44, justifyContent: 'center' },
});
