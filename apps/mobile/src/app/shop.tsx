import { BoardDef, BoardLook, boardLook, DEFAULT_THEME, minStake, ThemeId } from '@bao/engine';
import { Stack, useLocalSearchParams } from 'expo-router';
import { memo, ReactNode, useEffect, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Pit } from '@/components/Pit';
import { WoodSurface } from '@/components/WoodSurface';
import { useT } from '@/i18n';
import { useMonetize } from '@/monetize/context';
import { track } from '@/monitoring/analytics';
import type { StoreItem } from '@/monetize/purchases.types';
import { BoardColorsOverride, equippedTheme, useAccount } from '@/online/account';
import { buyTheme, equipTheme, errorText } from '@/online/api';
import { fonts, useTheme } from '@/theme';
import { Body, Btn, Icon, Panel, Screen } from '@/ui';
import { shade } from '@/ui/color';
import { Coin } from '@/components/Coin';
import { useStake } from '@/components/Stake';

/** A strip of the board's pits in its own colours, on its own wood. */
const Preview = memo(function Preview({ look: c }: { look: BoardLook }) {
  return (
    <BoardColorsOverride.Provider value={c}>
      <View style={[styles.preview, { backgroundColor: c.wood, borderColor: c.woodEdge, borderBottomColor: shade(c.woodEdge, -0.3) }]}>
        <WoodSurface look={c} radius={14} />
        {[2, 4, 1, 3, 2, 5].map((n, i) => (
          <Pit key={i} count={n} size={40} />
        ))}
      </View>
    </BoardColorsOverride.Provider>
  );
});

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

type Tab = 'boards' | 'coins';

const TAB_PAD = 5;
const TAB_GAP = 6;
const TAB_MS = 240;
const ease = Easing.inOut(Easing.cubic);

/**
 * Both tabs stay built (the boards are many animated pits: rebuilding them on every switch
 * dropped frames); the chosen one is shown and slides in from the side of its tab.
 */
function TabBody({ shown, from, children }: { shown: boolean; from: 1 | -1; children: ReactNode }) {
  const progress = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!shown) return;
    progress.value = 0;
    progress.value = withTiming(1, { duration: TAB_MS, easing: ease });
  }, [shown, progress]);
  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateX: (1 - progress.value) * 28 * from }],
  }));
  return <Animated.View style={[styles.tabBody, style, !shown && styles.hidden]}>{children}</Animated.View>;
}

/** The two halves of the shop, as tabs under Bao Pro. A gold pill slides to the chosen one. */
function Tabs({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  const tr = useT();
  const tabs: [Tab, string][] = [
    ['coins', tr('shop.getCoins')],
    ['boards', tr('shop.boards')],
  ];
  const [width, setWidth] = useState(0);
  const tabW = width > 0 ? (width - 2 * TAB_PAD - TAB_GAP) / 2 : 0;
  const index = tabs.findIndex(([id]) => id === tab);
  const x = useSharedValue(0);
  const placed = useRef(false);
  useEffect(() => {
    if (tabW <= 0) return;
    const to = index * (tabW + TAB_GAP);
    // Jump into place on the first layout (the shop can open on either tab); slide after that.
    x.value = placed.current ? withTiming(to, { duration: TAB_MS, easing: ease }) : to;
    placed.current = true;
  }, [index, tabW, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View style={styles.tabs} accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {tabW > 0 && <Animated.View pointerEvents="none" style={[styles.tabPill, { width: tabW }, pill]} />}
      {tabs.map(([id, label]) => {
        const on = tab === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(id)}
            style={styles.tab}
          >
            {id === 'coins' ? <Coin size={20} spin={false} /> : <Icon name="board" size={22} color={on ? '#4A2300' : '#C9B6E8'} />}
            <Text style={[styles.tabText, { color: on ? '#4A2300' : '#C9B6E8' }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function ShopScreen() {
  const t = useTheme();
  const tr = useT();
  // The shop opens on its coins tab; a link can ask for the boards instead.
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'boards' ? 'boards' : 'coins');
  const { wallet, online, boards, settings } = useAccount();
  const m = useMonetize();
  const [shopBusy, setShopBusy] = useState(false);
  const [busy, setBusy] = useState<ThemeId | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const owned = new Set([DEFAULT_THEME, ...(wallet?.owned ?? [])]);
  // Coin boards are bought with coins (Pro or not); the Pro board comes with Pro.
  const usable = (b: BoardDef) => owned.has(b.id) || (!!b.pro && m.isPro);
  const equipped = equippedTheme(wallet, boards);
  // Boards taken off sale still show for the players who own them.
  const shown = boards.filter((b) => b.onSale !== false || owned.has(b.id));
  const coins = useStake().coins ?? 0; // a new player's wallet isn't saved yet: they have the starter coins
  // Broke players get a refill from the ad (the server decides; this is just the label).
  const adReward = coins < minStake(settings) ? settings.refillReward : settings.adReward;

  const act = async (b: BoardDef) => {
    setBusy(b.id);
    setMessage(null);
    try {
      if (usable(b)) await equipTheme({ theme: b.id });
      else {
        await buyTheme({ theme: b.id });
        track('board bought', { theme: b.id });
        setMessage(tr('shop.yours', { name: b.name }));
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

      <Tabs tab={tab} onChange={setTab} />
      <TabBody shown={tab === 'boards'} from={1}>
      {shown.map((b) => {
        const id = b.id;
        const has = usable(b);
        const proBoard = !!b.pro;
        const viaPro = has && !owned.has(id);
        const on = equipped === id;
        const price = b.price;
        const short = !has && coins < price;
        // The Pro board can't be bought with coins: without Pro it's offered through Go Pro.
        const lockedPro = proBoard && !has;
        const label = on ? tr('shop.inUse') : has ? tr('shop.use') : lockedPro ? tr('pro.go') : tr('shop.buy', { price });
        return (
          <Panel key={id} border={on ? '#3BD16F' : '#4B2C78'} style={styles.card}>
            <Preview look={boardLook(b)} />
            <View style={styles.info}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: t.text }]}>{b.name}</Text>
                {viaPro && <Body muted>{tr('pro.board')}</Body>}
                {lockedPro && <Body muted>{tr('pro.only')}</Body>}
              </View>
              {on ? (
                <View style={styles.inUse} accessible accessibilityLabel={`${label} ${b.name}`}>
                  <Icon name="check" size={18} color="#3BD16F" stroke={3} />
                  <Text style={styles.inUseText}>{label}</Text>
                </View>
              ) : (
                <Btn
                  tone={has ? 'teal' : 'gold'}
                  size="sm"
                  label={busy === id ? '…' : label}
                  a11yLabel={`${label} ${b.name}`}
                  disabled={!online || busy !== null || (lockedPro ? !m.storeAvailable || shopBusy : short)}
                  onPress={() => (lockedPro ? run(m.goPro) : act(b))}
                />
              )}
            </View>
          </Panel>
        );
      })}
      </TabBody>
      <TabBody shown={tab === 'coins'} from={-1}>
        {online && (m.adsReady || m.items.length > 0) ? (
          <Panel>
            {m.adsReady && (
              <Btn tone="blue" size="md" disabled={shopBusy} onPress={() => run(m.watchAdForCoins)} a11yLabel={`${tr('shop.watchAd')}, +${adReward}`} faceStyle={styles.rowFace}>
                <Icon name="video" size={24} color="#FFF4E0" />
                <Text style={[styles.rowTitle, { color: t.text }]}>{tr('shop.watchAd')}</Text>
                <Text style={[styles.rowValue, { color: t.accent }]}>+{adReward}</Text>
              </Btn>
            )}
            {m.items.map(storeButton)}
          </Panel>
        ) : (
          <Panel>
            <Body muted style={{ textAlign: 'center' }}>{tr('shop.noBags')}</Body>
          </Panel>
        )}
      </TabBody>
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
  tabs: { flexDirection: 'row', gap: TAB_GAP, padding: TAB_PAD, borderRadius: 18, backgroundColor: '#1A0F2E', borderWidth: 2, borderColor: '#4B2C78', marginTop: 4 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 46, borderRadius: 13 },
  tabBody: { gap: 14 },
  hidden: { display: 'none' },
  tabPill: { position: 'absolute', top: TAB_PAD, bottom: TAB_PAD, left: TAB_PAD, borderRadius: 13, backgroundColor: '#FFC93C', boxShadow: '0px 3px 0px #B7791F' },
  tabText: { fontFamily: fonts.display, fontSize: 18 },
  bag: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  bagCoin: { position: 'absolute', bottom: 5, alignSelf: 'center' },
  rowFace: { justifyContent: 'flex-start', gap: 10 },
  rowTitle: { flex: 1, fontFamily: fonts.black, fontSize: 15 },
  rowValue: { fontFamily: fonts.display, fontSize: 18 },
});
