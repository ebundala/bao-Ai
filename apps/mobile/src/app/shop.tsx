import { AD_REWARD, MIN_STAKE, REFILL_REWARD, THEMES, ThemeId } from '@bao/engine';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import { Pit } from '@/components/Pit';
import { BOARD_COLORS } from '@/game/themes';
import { useT } from '@/i18n';
import { useMonetize } from '@/monetize/context';
import { track } from '@/monitoring/analytics';
import type { StoreItem } from '@/monetize/purchases.types';
import { BoardColorsOverride, equippedTheme, useAccount } from '@/online/account';
import { buyTheme, equipTheme, errorText } from '@/online/api';
import { fonts, useTheme } from '@/theme';
import { Body, Btn, Heading, Icon, Panel, Screen } from '@/ui';
import { shade } from '@/ui/color';
import { Coin } from '@/components/Coin';
import { useStake } from '@/components/Stake';

const IDS = Object.keys(THEMES) as ThemeId[];

/** A strip of the board's pits in its own colours, on its own wood. */
function Preview({ id }: { id: ThemeId }) {
  const c = BOARD_COLORS[id];
  return (
    <BoardColorsOverride.Provider value={c}>
      <LinearGradient colors={[shade(c.wood, 0.14), shade(c.wood, -0.18)]} style={[styles.preview, { borderColor: c.woodEdge, borderBottomColor: shade(c.woodEdge, -0.3) }]}>
        {[2, 4, 1, 3, 2, 5].map((n, i) => (
          <Pit key={i} count={n} size={40} />
        ))}
      </LinearGradient>
    </BoardColorsOverride.Provider>
  );
}

/** A coin bag: a gold bag with a coin on its front. */
function CoinBag() {
  return (
    <View style={styles.bag}>
      <Icon name="shop" size={32} color="#FFC93C" stroke={2} />
      <View style={styles.bagCoin}>
        <Coin size={16} spin={false} />
      </View>
    </View>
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
  // Coin boards are bought with coins (Pro or not); the Pro board comes with Pro.
  const usable = (id: ThemeId) => owned.has(id) || (!!THEMES[id].pro && m.isPro);
  const equipped = equippedTheme(wallet);
  const coins = useStake().coins ?? 0; // a new player's wallet isn't saved yet: they have the starter coins
  // Broke players get a refill from the ad (the server decides; this is just the label).
  const adReward = coins < MIN_STAKE ? REFILL_REWARD : AD_REWARD;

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
    <Btn key={item.id} tone="plum" size="md" disabled={shopBusy} onPress={() => run(() => m.buyCoins(item))} a11yLabel={`${item.title}, ${item.price}`} faceStyle={styles.rowFace}>
      <CoinBag />
      <Text style={[styles.rowTitle, { color: t.text }]}>{item.title}</Text>
      <Text style={[styles.rowValue, { color: t.accent }]}>{item.price}</Text>
    </Btn>
  );

  return (
    <Screen sky="board">
      <Stack.Screen options={{ title: tr('shop.title') }} />
      <View style={styles.coinRow} accessible accessibilityLabel={tr('shop.have', { n: coins })}>
        <Coin size={36} />
        <Text style={styles.coins}>{coins}</Text>
      </View>
      <Body muted style={{ textAlign: 'center' }}>{tr('shop.earn')}</Body>
      {message && (
        <View style={styles.toast} accessibilityLiveRegion="polite">
          <Text style={styles.toastText}>{message}</Text>
        </View>
      )}

      {(m.isPro || (online && m.storeAvailable)) && (
        <LinearGradient colors={['#7A1F1F', '#3B0C0C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.pro}>
          <View style={styles.proHead}>
            <Icon name="crown" size={32} color="#5A2E00" fill="#F5D76E" stroke={1.4} />
            <Text style={styles.proTitle}>{tr('pro.title')}</Text>
            {m.isPro && <Icon name="check" size={24} color="#F5D76E" stroke={3} />}
          </View>
          <Body style={{ color: '#FFE7C4' }}>{m.isPro ? tr('pro.active') : tr('pro.benefits')}</Body>
          {m.isPro ? (
            m.storeAvailable && (
              <Btn tone="ghost" label={tr('pro.manage')} disabled={shopBusy} onPress={() => run(async () => (await m.manageSubscription(), null))} faceStyle={{ borderColor: '#D4AF37' }} />
            )
          ) : (
            <>
              <Btn tone="gold" size="lg" label={tr('pro.go')} disabled={shopBusy} onPress={() => run(m.goPro)} />
              <Btn tone="ghost" size="sm" label={tr('shop.restore')} disabled={shopBusy} onPress={() => run(m.restore)} faceStyle={{ borderWidth: 0 }} />
            </>
          )}
        </LinearGradient>
      )}

      <Heading style={{ marginTop: 4 }}>{tr('shop.boards')}</Heading>
      {IDS.map((id) => {
        const has = usable(id);
        const proBoard = !!THEMES[id].pro;
        const viaPro = has && !owned.has(id);
        const on = equipped === id;
        const price = THEMES[id].price;
        const short = !has && coins < price;
        // The Pro board can't be bought with coins: without Pro it's offered through Go Pro.
        const lockedPro = proBoard && !has;
        const label = on ? tr('shop.inUse') : has ? tr('shop.use') : lockedPro ? tr('pro.go') : tr('shop.buy', { price });
        return (
          <Panel key={id} border={on ? '#3BD16F' : '#4B2C78'} style={styles.card}>
            <Preview id={id} />
            <View style={styles.info}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: t.text }]}>{THEMES[id].name}</Text>
                {viaPro && <Body muted>{tr('pro.board')}</Body>}
                {lockedPro && <Body muted>{tr('pro.only')}</Body>}
              </View>
              {on ? (
                <View style={styles.inUse} accessible accessibilityLabel={`${label} ${THEMES[id].name}`}>
                  <Icon name="check" size={18} color="#3BD16F" stroke={3} />
                  <Text style={styles.inUseText}>{label}</Text>
                </View>
              ) : (
                <Btn
                  tone={has ? 'teal' : 'gold'}
                  size="sm"
                  label={busy === id ? '…' : label}
                  a11yLabel={`${label} ${THEMES[id].name}`}
                  disabled={!online || busy !== null || (lockedPro ? !m.storeAvailable || shopBusy : short)}
                  onPress={() => (lockedPro ? run(m.goPro) : act(id))}
                />
              )}
            </View>
          </Panel>
        );
      })}

      {online && (m.adsReady || m.items.length > 0) && (
        <Panel>
          <Heading>{tr('shop.getCoins')}</Heading>
          {m.adsReady && (
            <Btn tone="blue" size="md" disabled={shopBusy} onPress={() => run(m.watchAdForCoins)} a11yLabel={`${tr('shop.watchAd')}, +${adReward}`} faceStyle={styles.rowFace}>
              <Icon name="video" size={24} color="#FFF4E0" />
              <Text style={[styles.rowTitle, { color: t.text }]}>{tr('shop.watchAd')}</Text>
              <Text style={[styles.rowValue, { color: t.accent }]}>+{adReward}</Text>
            </Btn>
          )}
          {m.items.map(storeButton)}
        </Panel>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  coinRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  coins: { fontSize: 40, fontFamily: fonts.display, color: '#FFC93C' },
  toast: { padding: 12, borderRadius: 14, backgroundColor: '#3BD16F' },
  toastText: { fontFamily: fonts.black, color: '#0B3318', textAlign: 'center' },
  pro: { borderRadius: 22, borderWidth: 3, borderColor: '#D4AF37', padding: 16, gap: 10 },
  proHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  proTitle: { flex: 1, fontFamily: fonts.display, fontSize: 26, color: '#F5D76E' },
  card: { gap: 10, padding: 12 },
  preview: { flexDirection: 'row', justifyContent: 'center', borderRadius: 16, borderWidth: 2, borderBottomWidth: 5, padding: 6 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 19, fontFamily: fonts.display },
  inUse: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 12, borderRadius: 14, borderWidth: 2, borderColor: '#3BD16F' },
  inUseText: { fontFamily: fonts.black, fontSize: 14, color: '#3BD16F' },
  bag: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  bagCoin: { position: 'absolute', bottom: 5, alignSelf: 'center' },
  rowFace: { justifyContent: 'flex-start', gap: 10 },
  rowTitle: { flex: 1, fontFamily: fonts.black, fontSize: 15 },
  rowValue: { fontFamily: fonts.display, fontSize: 18 },
});
