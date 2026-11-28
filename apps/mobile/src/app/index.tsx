import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BoardPreview } from '@/components/BoardPreview';
import { Coin } from '@/components/Coin';
import { useStake } from '@/components/Stake';
import { VARIANTS, variantBlurb, variantOrigin } from '@/game/variants';
import { StringKey, useT } from '@/i18n';
import { useAccount } from '@/online/account';
import { fonts, useTheme } from '@/theme';
import { Backdrop, Btn, Icon, IconName, Label } from '@/ui';

const TABS: [StringKey, '/shop' | '/leaderboard' | '/guide' | '/profile', IconName][] = [
  ['home.boards', '/shop', 'board'],
  ['home.leaderboard', '/leaderboard', 'ranks'],
  ['home.guide', '/guide', 'book'],
  ['home.profile', '/profile', 'user'],
];

export default function Home() {
  const t = useTheme();
  const tr = useT();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { online, profile } = useAccount();
  const { coins } = useStake();
  const [index, setIndex] = useState(0);
  const v = VARIANTS[index]!;
  const count = VARIANTS.length;
  // Eight pit-widths across for every game (Bao's 8 pits, or 6 pits and two stores).
  const pit = Math.max(18, Math.min(30, Math.floor((Math.min(width, 640) - 32 - 24 - 2 * 52 - 40) / 8)));
  const name = profile?.name?.trim();

  const tab = ([label, href, icon]: (typeof TABS)[number]) => (
    <Pressable
      key={href}
      accessibilityRole="link"
      onPress={() => router.push(href)}
      style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.6 : 1 }]}
    >
      <Icon name={icon} size={24} color={t.muted} />
      <Text numberOfLines={1} style={[styles.tabText, { color: t.muted }]}>
        {tr(label)}
      </Text>
    </Pressable>
  );

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <Backdrop sky="dusk" scenery />
      <ScrollView contentContainerStyle={[styles.page, { paddingBottom: 110 + insets.bottom }]}>
        {/* The player: profile on the left, coins on the right. */}
        <View style={styles.hud}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={tr('home.profile')}
            onPress={() => router.push('/profile')}
            style={({ pressed }) => [styles.me, { opacity: pressed ? 0.7 : 1 }]}
          >
            <View style={styles.portrait}>
              <View style={styles.portraitInner}>
                {name ? (
                  <Text style={styles.initial}>{name.charAt(0).toUpperCase()}</Text>
                ) : (
                  <Icon name="user" size={24} color={t.accent} />
                )}
              </View>
            </View>
            <Text numberOfLines={1} style={[styles.meName, { color: t.text }]}>
              {name || tr('home.profile')}
            </Text>
          </Pressable>
          {online && (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={tr('coins.label', { n: coins ?? 0 })}
              onPress={() => router.push('/shop')}
              style={({ pressed }) => [styles.coins, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Coin size={24} />
              <Text style={[styles.coinText, { color: t.text }]}>{coins ?? '…'}</Text>
              <View style={styles.plus}>
                <Icon name="plus" size={14} color="#0B3318" stroke={3} />
              </View>
            </Pressable>
          )}
        </View>

        <View style={styles.logoWrap} accessible accessibilityRole="header" accessibilityLabel="Bao">
          <Text style={styles.logo}>BAO</Text>
          <Text style={[styles.subtitle, { color: '#E6D9FF' }]}>{tr('home.subtitle')}</Text>
        </View>

        <Btn tone="blue" size="lg" icon="globe" label={tr('home.online')} sub={tr('home.onlineSub')} onPress={() => router.push('/online')} faceStyle={styles.bigFace} />
        <View style={styles.pair}>
          <Btn fill tone="teal" icon="friends" label={tr('home.friends')} lines={2} onPress={() => router.push('/friends')} faceStyle={styles.tileFace} />
          <Btn fill tone="red" icon="trophy" label={tr('home.leagues')} lines={2} onPress={() => router.push('/leagues')} faceStyle={styles.tileFace} />
        </View>

        {/* On this device: pick a game, then an opponent. */}
        <View style={styles.device}>
          <Label style={{ textAlign: 'center' }}>{tr('home.thisDevice')}</Label>
          <View style={styles.carousel}>
            <Btn size="sm" icon="chevL" a11yLabel={tr('play.prev')} onPress={() => setIndex((index + count - 1) % count)} faceStyle={styles.arrow} />
            <View style={styles.preview} accessible accessibilityLabel={v.title}>
              <BoardPreview id={v.id} size={pit} />
            </View>
            <Btn size="sm" icon="chevR" a11yLabel={tr('play.next')} onPress={() => setIndex((index + 1) % count)} faceStyle={styles.arrow} />
          </View>
          <View style={styles.gameText} accessibilityLiveRegion="polite">
            <Text style={[styles.gameTitle, { color: t.text }]}>{v.title}</Text>
            <Text style={[styles.origin, { color: t.accent }]}>{variantOrigin(v.id)}</Text>
            <Text style={[styles.blurb, { color: '#E6D9FF' }]}>{variantBlurb(v.id)}</Text>
          </View>
          <View style={styles.dots} accessible accessibilityLabel={tr('play.gameOf', { n: index + 1, total: count })}>
            {VARIANTS.map((g, i) => (
              <View key={g.id} style={[styles.dot, i === index && styles.dotOn]} />
            ))}
          </View>
          <Btn
            tone="gold"
            size="xl"
            icon="play"
            label={tr('home.play')}
            a11yLabel={`${tr('home.play')}: ${v.title}`}
            onPress={() => router.push({ pathname: '/play/[variant]', params: { variant: v.id } })}
          />
        </View>
      </ScrollView>

      <View style={[styles.tabBar, { bottom: 12 + insets.bottom }]} accessibilityRole="tablist">
        {tab(TABS[0]!)}
        {tab(TABS[1]!)}
        <View style={styles.homeTab} accessibilityRole="tab" accessibilityState={{ selected: true }} accessibilityLabel="Bao">
          <Icon name="home" size={28} color="#4A2300" stroke={2.6} />
        </View>
        {tab(TABS[2]!)}
        {tab(TABS[3]!)}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#120B2A' },
  page: { padding: 16, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' },
  hud: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 },
  me: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  portrait: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: '#F59A0B',
    borderBottomWidth: 4,
    borderBottomColor: '#8A3F0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  portraitInner: { width: 40, height: 40, borderRadius: 11, backgroundColor: '#2A1846', alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: fonts.display, fontSize: 20, color: '#FFC93C' },
  meName: { flexShrink: 1, fontFamily: fonts.black, fontSize: 16 },
  coins: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingLeft: 6,
    paddingRight: 5,
    borderRadius: 20,
    backgroundColor: '#0D0820',
  },
  coinText: { fontFamily: fonts.display, fontSize: 18 },
  plus: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#3BD16F', alignItems: 'center', justifyContent: 'center' },
  logoWrap: { alignItems: 'center', gap: 6 },
  logo: {
    fontFamily: fonts.display,
    fontSize: 80,
    lineHeight: 84,
    letterSpacing: 4,
    color: '#FFC93C',
    textShadowColor: '#8A3F0B',
    textShadowOffset: { width: 0, height: 6 },
    textShadowRadius: 0,
  },
  subtitle: { fontFamily: fonts.bold, fontSize: 14, textAlign: 'center' },
  bigFace: { minHeight: 76, justifyContent: 'flex-start' },
  pair: { flexDirection: 'row', gap: 10 },
  tileFace: { minHeight: 72 },
  device: {
    alignItems: 'stretch',
    gap: 10,
    padding: 14,
    borderRadius: 24,
    backgroundColor: 'rgba(13,8,32,0.72)',
    borderWidth: 2,
    borderColor: '#4B2C78',
  },
  carousel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  arrow: { width: 44, paddingHorizontal: 0 },
  preview: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 120, paddingBottom: 8 },
  gameText: { alignItems: 'center', gap: 2, minHeight: 74 },
  gameTitle: { fontFamily: fonts.display, fontSize: 24 },
  origin: { fontFamily: fonts.black, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase' },
  blurb: { fontFamily: fonts.bold, fontSize: 13, textAlign: 'center', lineHeight: 18 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#4B2C78' },
  dotOn: { width: 18, backgroundColor: '#FFC93C' },
  tabBar: {
    position: 'absolute',
    left: 12,
    right: 12,
    height: 68,
    maxWidth: 616,
    alignSelf: 'center',
    borderRadius: 24,
    backgroundColor: '#22133D',
    borderWidth: 2,
    borderColor: '#4B2C78',
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 56 },
  tabText: { fontFamily: fonts.black, fontSize: 11 },
  homeTab: {
    width: 62,
    height: 62,
    marginTop: -26,
    borderRadius: 22,
    backgroundColor: '#FFC93C',
    borderWidth: 3,
    borderColor: '#5A2E00',
    borderBottomWidth: 6,
    borderBottomColor: '#A35A00',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
