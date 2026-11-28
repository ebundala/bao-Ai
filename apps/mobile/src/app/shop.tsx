import { THEMES, ThemeId } from '@bao/engine';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pit } from '@/components/Pit';
import { BOARD_COLORS } from '@/game/themes';
import { useT } from '@/i18n';
import { useMonetize } from '@/monetize/context';
import { track } from '@/monitoring/analytics';
import type { StoreItem } from '@/monetize/purchases.types';
import { BoardColorsOverride, equippedTheme, useAccount } from '@/online/account';
import { buyTheme, equipTheme, errorText } from '@/online/api';
import { useTheme } from '@/theme';
import { Coin } from '@/components/Coin';
import { useStake } from '@/components/Stake';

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
  const tr = useT();
  const { wallet, online } = useAccount();
  const m = useMonetize();
  const [shopBusy, setShopBusy] = useState(false);
  const [busy, setBusy] = useState<ThemeId | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const owned = new Set(wallet?.owned ?? ['classic']);
  // Pro unlocks every board: it can be used without buying it.
  const usable = (id: ThemeId) => owned.has(id) || m.isPro;
  const equipped = equippedTheme(wallet);
  const coins = useStake().coins ?? 0; // a new player's wallet isn't saved yet: they have the starter coins

  const act = async (id: ThemeId) => {
    setBusy(id);
    setMessage(null);
    try {
      if (usable(id)) await equipTheme({ theme: id });
      else {
        await buyTheme({ theme: id });
        track('board bought', { theme: id });
        setMessage(tr('shop.yours', { name: THEMES[id].name }));
      }
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const run = async (fn: () => Promise<string | null>) => {
    setShopBusy(true);
    setMessage(null);
    try {
      setMessage(await fn());
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setShopBusy(false);
    }
  };

  const storeButton = (item: StoreItem) => (
    <Pressable
      key={item.id}
      accessibilityRole="button"
      disabled={shopBusy}
      onPress={() => run(() => m.buyCoins(item))}
      style={[styles.getRow, { borderColor: t.border }]}
    >
      <Text style={[styles.getTitle, { color: t.text }]}>{item.title}</Text>
      <Text style={{ color: t.accent, fontWeight: '800' }}>{item.price}</Text>
    </Pressable>
  );

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: tr('shop.title') }} />
      <View style={styles.coinRow} accessible accessibilityLabel={tr('shop.have', { n: coins })}>
        <Coin size={32} />
        <Text style={[styles.coins, { color: t.text }]}>{coins}</Text>
      </View>
      <Text style={{ color: t.muted }}>{tr('shop.earn')}</Text>
      {message && <Text style={{ color: t.accent, fontWeight: '700' }}>{message}</Text>}

      {(m.isPro || (online && m.storeAvailable)) && (
        <View style={[styles.getCard, { backgroundColor: t.card, borderColor: t.accent }]}>
          <Text style={[styles.name, { color: t.text }]}>
            {tr('pro.title')}
            {m.isPro ? ' ✓' : ''}
          </Text>
          <Text style={{ color: t.muted }}>{m.isPro ? tr('pro.active') : tr('pro.benefits')}</Text>
          {m.isPro ? (
            m.storeAvailable && (
              <Pressable
                accessibilityRole="button"
                disabled={shopBusy}
                onPress={() => run(async () => (await m.manageSubscription(), null))}
                style={[styles.proButton, { borderColor: t.accent }]}
              >
                <Text style={{ color: t.accent, fontWeight: '800' }}>{tr('pro.manage')}</Text>
              </Pressable>
            )
          ) : (
            <>
              <Pressable
                accessibilityRole="button"
                disabled={shopBusy}
                onPress={() => run(m.goPro)}
                style={[styles.proButton, { backgroundColor: t.accent, borderColor: t.accent }]}
              >
                <Text style={{ color: '#fff', fontWeight: '800' }}>{tr('pro.go')}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={shopBusy} onPress={() => run(m.restore)} style={styles.restore}>
                <Text style={{ color: t.muted, fontWeight: '700' }}>{tr('shop.restore')}</Text>
              </Pressable>
            </>
          )}
        </View>
      )}

      {online && (m.adsReady || m.items.length > 0) && (
        <View style={[styles.getCard, { backgroundColor: t.card, borderColor: t.border }]}>
          <Text style={[styles.name, { color: t.text }]}>{tr('shop.getCoins')}</Text>
          {m.adsReady && (
            <Pressable
              accessibilityRole="button"
              disabled={shopBusy}
              onPress={() => run(m.watchAdForCoins)}
              style={[styles.getRow, { borderColor: t.border }]}
            >
              <Text style={[styles.getTitle, { color: t.text }]}>{tr('shop.watchAd')}</Text>
              <Text style={{ color: t.accent, fontWeight: '800' }}>+25</Text>
            </Pressable>
          )}
          {m.items.map(storeButton)}
        </View>
      )}

      {IDS.map((id) => {
        const has = usable(id);
        const viaPro = has && !owned.has(id);
        const on = equipped === id;
        const price = THEMES[id].price;
        const short = !has && coins < price;
        const label = on ? tr('shop.inUse') : has ? tr('shop.use') : tr('shop.buy', { price });
        return (
          <View key={id} style={[styles.card, { backgroundColor: t.card, borderColor: on ? t.accent : t.border }]}>
            <Preview id={id} />
            <View style={styles.info}>
              <Text style={[styles.name, { color: t.text }]}>{THEMES[id].name}</Text>
              {viaPro && <Text style={{ color: t.muted, fontSize: 12 }}>{tr('pro.board')}</Text>}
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
  coinRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  coins: { fontSize: 28, fontWeight: '900', fontVariant: ['tabular-nums'] },
  card: { borderWidth: 2, borderRadius: 16, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  preview: { flexDirection: 'row', borderRadius: 12, borderWidth: 2, padding: 6 },
  info: { flex: 1, gap: 8 },
  name: { fontSize: 17, fontWeight: '800' },
  getCard: { borderWidth: 2, borderRadius: 16, padding: 14, gap: 8 },
  getRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 48 },
  getTitle: { fontSize: 16, fontWeight: '700' },
  proButton: { alignSelf: 'flex-start', borderRadius: 999, borderWidth: 2, paddingHorizontal: 18, paddingVertical: 10, minHeight: 44, justifyContent: 'center' },
  restore: { alignSelf: 'center', padding: 10, minHeight: 44, justifyContent: 'center' },
  button: { alignSelf: 'flex-start', borderRadius: 999, borderWidth: 2, paddingHorizontal: 16, paddingVertical: 8, minHeight: 40, justifyContent: 'center' },
});
