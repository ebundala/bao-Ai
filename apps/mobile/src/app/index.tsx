import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { GestureResponderEvent, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BoardPreview } from '@/components/BoardPreview';
import { Coin } from '@/components/Coin';
import { OnlineBadge } from '@/components/OnlineBadge';
import { useStake } from '@/components/Stake';
import { boardDimensions } from '@/game/boardLayout';
import { VARIANTS, variantBlurb, variantOrigin } from '@/game/variants';
import { StringKey, useT } from '@/i18n';
import { AdCoinsButton } from '@/monetize/AdCoins';
import { InboxButton } from '@/online/Inbox';
import { useAccount } from '@/online/account';
import { fonts, useTheme } from '@/theme';
import { Backdrop, Btn, drop, Icon, IconName, Label, textDrop } from '@/ui';

/** The board's wooden lip shows this far below its frame (Board's `lip` style). */
const BOARD_LIP = 10;
/** Game picker transition: out, then in (ms). */
const SLIDE_OUT = 140;
const SLIDE_IN = 220;
/** How far a sideways swipe on the game card must travel to switch games (dp). */
const SWIPE_MIN = 40;
/** The board fades in a little slower than the text slides, so the new seeds appear softly. */
const BOARD_FADE_IN = 320;

const TABS: [StringKey, '/shop' | '/leaderboard' | '/guide' | '/profile', IconName][] = [
  ['home.shop', '/shop', 'shop'],
  ['home.leaderboard', '/leaderboard', 'ranks'],
  ['home.guide', '/guide', 'book'],
  ['home.profile', '/profile', 'user'],
];

export default function Home() {
  const t = useTheme();
  const tr = useT();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // Shorter phones get a smaller logo so the menu still fits without scrolling.
  const compact = height < 760;
  const { online, profile } = useAccount();
  const { coins } = useStake();
  const [index, setIndex] = useState(0);
  const v = VARIANTS[index]!;
  const count = VARIANTS.length;
  // Eight pit-widths across for every game (Bao's 8 pits, or 6 pits and two stores).
  // Capped small enough that the whole home screen fits a phone without scrolling.
  const pit = Math.max(18, Math.min(22, Math.floor((Math.min(width, 640) - 32 - 24 - 2 * 52 - 40) / 8)));
  const name = profile?.name?.trim();
  // The picker is as tall as the tallest board (plus its wooden lip), so switching between a
  // four-row Bao and a two-row board doesn't make the card jump; smaller boards sit centred.
  const previewHeight = Math.max(...VARIANTS.map((g) => boardDimensions(g, pit).height)) + BOARD_LIP;

  // The Play online button gently grows and shrinks to draw the eye (still with reduced motion).
  const reduce = useReducedMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (reduce) {
      cancelAnimation(pulse);
      pulse.value = 0;
      return;
    }
    pulse.value = withRepeat(
      withTiming(1, {
        duration: 1100,
        easing: Easing.inOut(Easing.sin),
        reduceMotion: ReduceMotion.System,
      }),
      -1,
      true,
    );
    return () => cancelAnimation(pulse);
  }, [reduce, pulse]);
  const breathe = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 0.035 }],
  }));

  // Game picker: the shown game slides out (ease in), then the next slides in from the other
  // side (ease out) while its board fades in (ease in-out). `target` is where repeated taps are
  // heading, ahead of what's shown; `from` is the side the next game comes in from.
  const slide = useSharedValue(0);
  const fade = useSharedValue(1);
  const target = useRef(0);
  const from = useRef<1 | -1 | 0>(0);
  const swap = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(swap.current ?? undefined), []);
  const go = (d: 1 | -1) => {
    const next = (target.current + d + count) % count;
    target.current = next;
    clearTimeout(swap.current ?? undefined);
    if (reduce) {
      setIndex(next);
      return;
    }
    slide.value = withTiming(-d, {
      duration: SLIDE_OUT,
      easing: Easing.in(Easing.cubic),
    });
    fade.value = withTiming(0, {
      duration: SLIDE_OUT,
      easing: Easing.in(Easing.cubic),
    });
    swap.current = setTimeout(() => {
      from.current = d;
      setIndex(next);
    }, SLIDE_OUT);
  };
  // Bring the new game in only once it has rendered: started any earlier, the old board would
  // show again (with its seeds) for the frame or two React takes to draw the new one.
  useEffect(() => {
    const d = from.current;
    if (!d) return;
    from.current = 0;
    slide.value = d;
    slide.value = withTiming(0, {
      duration: SLIDE_IN,
      easing: Easing.out(Easing.cubic),
    });
    fade.value = 0;
    fade.value = withTiming(1, {
      duration: BOARD_FADE_IN,
      easing: Easing.inOut(Easing.cubic),
    });
  }, [index, slide, fade]);
  // Swiping the card sideways switches games like the arrows: left for the next, right for the
  // previous. It only claims clearly sideways drags, so the page still scrolls and taps still land.
  const touch = useRef({ x: 0, y: 0 });
  const swipe = {
    onTouchStart: (e: GestureResponderEvent) => {
      touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    },
    onMoveShouldSetResponder: (e: GestureResponderEvent) => {
      const dx = e.nativeEvent.pageX - touch.current.x;
      const dy = e.nativeEvent.pageY - touch.current.y;
      return Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5;
    },
    onResponderTerminationRequest: () => false,
    onResponderRelease: (e: GestureResponderEvent) => {
      const dx = e.nativeEvent.pageX - touch.current.x;
      if (Math.abs(dx) > SWIPE_MIN) go(dx < 0 ? 1 : -1);
    },
  };
  const slideStyle = useAnimatedStyle(() => ({
    opacity: 1 - Math.abs(slide.value),
    transform: [{ translateX: slide.value * 48 }],
  }));
  const boardStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateX: slide.value * 48 }],
  }));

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
      <ScrollView contentContainerStyle={[styles.page, { paddingBottom: 96 + insets.bottom }]}>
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
              onPress={() => router.push({ pathname: '/shop', params: { tab: 'coins' } })}
              style={({ pressed }) => [styles.coins, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Coin size={24} />
              <Text style={[styles.coinText, { color: t.text }]}>{coins ?? '…'}</Text>
              <View style={styles.plus}>
                <Icon name="plus" size={14} color="#0B3318" stroke={3} />
              </View>
            </Pressable>
          )}
          {/* Games in progress and rematch requests. */}
          <InboxButton />
        </View>

        <View style={styles.logoWrap} accessible accessibilityRole="header" accessibilityLabel="Bao">
          {/* The lip is a copy of the word drawn behind it (Android drops text shadows with no blur). */}
          <View>
            <Text style={[styles.logo, styles.logoLip, compact && styles.logoCompact]} importantForAccessibility="no">
              BAO
            </Text>
            <Text style={[styles.logo, styles.logoFace, compact && styles.logoCompact]}>BAO</Text>
          </View>
          <Text style={styles.subtitle}>{tr('home.subtitle')}</Text>
        </View>

        {/* Playing online is the main thing to do here: the button breathes and its badge pulses. */}
        <Animated.View style={breathe}>
          <Btn
            tone="blue"
            size="lg"
            renderIcon={(color) => <OnlineBadge color={color} />}
            label={tr('home.online')}
            sub={tr('home.onlineSub')}
            onPress={() => router.push('/online')}
            faceStyle={styles.bigFace}
          />
        </Animated.View>
        <View style={styles.pair}>
          <Btn fill tone="teal" icon="friends" label={tr('home.friends')} lines={2} onPress={() => router.push('/friends')} faceStyle={styles.tileFace} />
          <Btn fill tone="red" icon="trophy" label={tr('home.leagues')} lines={2} onPress={() => router.push('/leagues')} faceStyle={styles.tileFace} />
        </View>

        {/* On this device: pick a game, then an opponent. */}
        <View style={styles.device} {...swipe}>
          <Label style={[{ textAlign: 'center' }, textDrop]}>{tr('home.thisDevice')}</Label>
          <View style={styles.carousel}>
            <Btn size="sm" icon="chevL" a11yLabel={tr('play.prev')} onPress={() => go(-1)} faceStyle={styles.arrow} />
            {/* Touch passes through (pointerEvents none): the hidden boards' pits would otherwise
                catch taps meant for the arrows. Swipes are handled by the card around it.
                Every board is drawn once and kept, stacked; switching only changes which one shows,
                so the next board can fade in at once instead of waiting to be drawn. Each layer is
                hidden underneath its animated style, so a newly shown one can't flash for a frame
                before the fade takes it over. */}
            <View style={[styles.preview, { height: previewHeight }]} pointerEvents="none" accessible accessibilityLabel={v.title}>
              {VARIANTS.map((g, i) => (
                <Animated.View key={g.id} style={[styles.previewLayer, styles.hidden, i === index && boardStyle]}>
                  <BoardPreview id={g.id} size={pit} />
                </Animated.View>
              ))}
            </View>
            <Btn size="sm" icon="chevR" a11yLabel={tr('play.next')} onPress={() => go(1)} faceStyle={styles.arrow} />
          </View>
          <Animated.View style={[styles.gameText, slideStyle]} accessibilityLiveRegion="polite">
            <Text style={[styles.gameTitle, { color: t.text }]}>{v.title}</Text>
            <Text style={[styles.origin, { color: t.accent }]}>{variantOrigin(v.id)}</Text>
            <View style={styles.blurbBox}>
              <Text numberOfLines={2} style={[styles.blurb, { color: '#E6D9FF' }]}>
                {variantBlurb(v.id)}
              </Text>
            </View>
          </Animated.View>
          <View
            style={styles.dots}
            accessible
            accessibilityLabel={tr('play.gameOf', {
              n: index + 1,
              total: count,
            })}
          >
            {VARIANTS.map((g, i) => (
              <View key={g.id} style={[styles.dot, i === index && styles.dotOn]} />
            ))}
          </View>
          <Btn
            tone="gold"
            size="lg"
            icon="play"
            label={tr('home.play')}
            a11yLabel={`${tr('home.play')}: ${v.title}`}
            onPress={() =>
              router.push({
                pathname: '/play/[variant]',
                params: { variant: v.id },
              })
            }
          />
        </View>

        {/* Free coins for an ad (shown while ads are ready and rewards are left today). */}
        <AdCoinsButton size="md" />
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
  page: {
    paddingHorizontal: 16,
    paddingTop: 14,
    gap: 12,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  // Drawn above the logo, so the coin and bell buttons' lip and shadow aren't covered.
  hud: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, zIndex: 1 },
  me: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
  },
  portrait: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: '#F59A0B',
    alignItems: 'center',
    justifyContent: 'center',
    ...drop,
  },
  portraitInner: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: '#2A1846',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { fontFamily: fonts.display, fontSize: 20, color: '#FFC93C' },
  // Display type with a hard lip under it, like the logo and the buttons' labels.
  meName: {
    flexShrink: 1,
    fontFamily: fonts.display,
    fontSize: 21,
    letterSpacing: 0.5,
    // Plum, not black: a dark lip vanishes into the night sky.
    textShadowColor: '#5B3A8E',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 1,
  },
  coins: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 44,
    paddingLeft: 6,
    paddingRight: 5,
    borderRadius: 22,
    backgroundColor: '#2A1846',
    borderWidth: 2,
    borderColor: '#4B2C78',
    // The buttons' lip and drop shadow.
    // A darker purple lip, not near-black: black read as a shadow band across the button.
    borderBottomWidth: 4,
    borderBottomColor: '#33205C',
    ...drop,
  },
  coinText: { fontFamily: fonts.display, fontSize: 18 },
  plus: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#3BD16F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Pulled up under the HUD: the display font leaves room above its capitals.
  logoWrap: { alignItems: 'center', gap: 2, marginTop: -8 },
  logo: {
    fontFamily: fonts.display,
    fontSize: 68,
    lineHeight: 66,
    letterSpacing: 4,
    color: '#FFC93C',
  },
  // Same chunky lip as the buttons, plus a soft drop shadow under it all.
  logoLip: {
    position: 'absolute',
    top: 6,
    left: 0,
    right: 0,
    color: '#8A3F0B',
    textShadowColor: 'rgba(0,0,0,0.55)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 10,
  },
  logoFace: { marginBottom: 4 },
  logoCompact: { fontSize: 52, lineHeight: 52 },
  // Same cream and hard lip as the player's name, straight on the sky.
  subtitle: {
    color: '#FFF4E0',
    fontFamily: fonts.black,
    fontSize: 14,
    textAlign: 'center',
    textShadowColor: '#5B3A8E',
    textShadowOffset: { width: 0, height: 2.5 },
    textShadowRadius: 1,
  },
  bigFace: { minHeight: 68, justifyContent: 'flex-start' },
  pair: { flexDirection: 'row', gap: 10 },
  tileFace: { minHeight: 62 },
  device: {
    alignItems: 'stretch',
    gap: 8,
    padding: 12,
    borderRadius: 24,
    backgroundColor: 'rgba(13,8,32,0.72)',
    borderWidth: 2,
    borderColor: '#4B2C78',
    ...drop,
  },
  carousel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  arrow: { width: 44, paddingHorizontal: 0 },
  preview: { flex: 1 },
  previewLayer: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: BOARD_LIP,
  },
  hidden: { opacity: 0 },
  gameText: { alignItems: 'center', gap: 2 },
  gameTitle: { fontFamily: fonts.display, fontSize: 24, ...textDrop },
  origin: {
    fontFamily: fonts.black,
    fontSize: 12,
    letterSpacing: 1,
    textTransform: 'uppercase',
    ...textDrop,
  },
  // A fixed box with room for two lines (the longest blurbs take two), so the card keeps its
  // height: Android measures two lines a little taller than 2 × lineHeight.
  blurbBox: { height: 42, alignSelf: 'stretch' },
  blurb: {
    fontFamily: fonts.bold,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    ...textDrop,
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5 },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#4B2C78',
    ...drop,
  },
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
    ...drop,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minHeight: 56,
  },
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
    ...drop,
  },
});
