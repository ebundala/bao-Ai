import { THEMES, ThemeId } from '@bao/engine';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pit } from '@/components/Pit';
import { BOARD_COLORS } from '@/game/themes';
import { BoardColorsOverride, equippedTheme, useAccount } from '@/online/account';
import { buyTheme, equipTheme, errorText } from '@/online/api';
import { useTheme } from '@/theme';

const IDS = Object.keys(THEMES) as ThemeId[];

/** A strip of three pits in the given board's colors. */
function Preview({ id }: { id: ThemeId }) {
  const c = BOARD_COLORS[id];
  return (
    <BoardColorsOverride.Provider value={c}>
      <View style={[styles.preview, { backgroundColor: c.wood, borderColor: c.woodEdge }]}>
        {[3, 6, 1].map((n, i) => (
          <Pit key={i} count={n} size={44} />
        ))}
      </View>
    </BoardColorsOverride.Provider>
  );
}

export default function ShopScreen() {
  const t = useTheme();
  const { wallet, online } = useAccount();
  const [busy, setBusy] = useState<ThemeId | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const owned = new Set(wallet?.owned ?? ['classic']);
  const equipped = equippedTheme(wallet);
  const coins = wallet?.coins ?? 0;

  const act = async (id: ThemeId) => {
    setBusy(id);
    setMessage(null);
    try {
      if (owned.has(id)) await equipTheme({ theme: id });
      else {
        await buyTheme({ theme: id });
        setMessage(`${THEMES[id].name} is yours!`);
      }
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'Boards' }} />
      <Text style={[styles.coins, { color: t.text }]} accessibilityLabel={`You have ${coins} coins`}>
        🪙 {coins}
      </Text>
      <Text style={{ color: t.muted }}>Earn coins by playing online and with the daily bonus.</Text>
      {message && <Text style={{ color: t.accent, fontWeight: '700' }}>{message}</Text>}

      {IDS.map((id) => {
        const has = owned.has(id);
        const on = equipped === id;
        const price = THEMES[id].price;
        const short = !has && coins < price;
        const label = on ? 'In use' : has ? 'Use' : `Buy · ${price}`;
        return (
          <View key={id} style={[styles.card, { backgroundColor: t.card, borderColor: on ? t.accent : t.border }]}>
            <Preview id={id} />
            <View style={styles.info}>
              <Text style={[styles.name, { color: t.text }]}>{THEMES[id].name}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${label} ${THEMES[id].name}`}
                disabled={!online || on || short || busy !== null}
                onPress={() => act(id)}
                style={[
                  styles.button,
                  { backgroundColor: on ? t.card : t.accent, borderColor: t.accent, opacity: !online || short ? 0.45 : 1 },
                ]}
              >
                <Text style={{ color: on ? t.accent : '#fff', fontWeight: '800' }}>{busy === id ? '…' : label}</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' },
  coins: { fontSize: 28, fontWeight: '900', fontVariant: ['tabular-nums'] },
  card: { borderWidth: 2, borderRadius: 16, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  preview: { flexDirection: 'row', borderRadius: 12, borderWidth: 2, padding: 6 },
  info: { flex: 1, gap: 8 },
  name: { fontSize: 17, fontWeight: '800' },
  button: { alignSelf: 'flex-start', borderRadius: 999, borderWidth: 2, paddingHorizontal: 16, paddingVertical: 8, minHeight: 40, justifyContent: 'center' },
});
