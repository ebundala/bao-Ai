import { minStake } from '@bao/engine';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '@/i18n';
import { useAccount } from '@/online/account';
import { errorText } from '@/online/api';
import { fonts } from '@/theme';
import { Btn, drop, Icon } from '@/ui';
import { useMonetize } from './context';

const day = (ms: number) => Math.floor(ms / 86_400_000); // the server's UTC day

/**
 * Whether the player can watch an ad for coins right now, and how many it pays: a refill
 * when they can't afford the lowest table, otherwise the regular reward. Mirrors the
 * server's daily limits so the button hides once they're used up (the server still decides).
 */
export function useAdCoins() {
  const m = useMonetize();
  const { wallet, walletLoaded, online, settings } = useAccount();
  // As in useStake: no saved wallet yet means a new player with the starting coins.
  const coins = wallet ? wallet.coins : walletLoaded ? settings.starterCoins : null;
  // Read once per screen: close enough for a daily limit, and the server has the final say.
  const [today] = useState(() => day(Date.now()));
  const used = (d?: number, n?: number) => (d === today ? (n ?? 0) : 0);
  const refill = coins !== null && coins < minStake(settings) && settings.refillsPerDay - used(wallet?.refillDay, wallet?.refillCount) > 0;
  const adsLeft = settings.adRewardsPerDay - used(wallet?.adDay, wallet?.adCount);
  return {
    available: online && m.adsReady && (refill || adsLeft > 0),
    reward: refill ? settings.refillReward : settings.adReward,
    watch: m.watchAdForCoins,
  };
}

/** Shows the outcome of an ad (or why it failed) for a few seconds. */
function useNote() {
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 4000);
    return () => clearTimeout(id);
  }, [note]);
  return [note, setNote] as const;
}

/**
 * Watch an ad for coins, from wherever coins are shown. `chip` is the small pill beside the
 * coin count on the home screen; `row` is a full-width button (at the tables, when short).
 */
export function AdCoinsButton({ look }: { look: 'chip' | 'row' }) {
  const tr = useT();
  const { available, reward, watch } = useAdCoins();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useNote();
  if (!available && !note) return null;

  const run = async () => {
    setBusy(true);
    setNote(null);
    try {
      setNote(await watch());
    } catch (e) {
      setNote(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const label = `${tr('shop.watchAd')}, +${reward}`;

  if (look === 'row') {
    return (
      <View style={styles.rowWrap}>
        {available && (
          <Btn tone="blue" size="sm" disabled={busy} onPress={run} a11yLabel={label} faceStyle={styles.rowFace}>
            <Icon name="video" size={20} color="#FFF4E0" />
            <Text style={styles.rowTitle}>{tr('shop.watchAd')}</Text>
            <Text style={styles.rowValue}>+{reward}</Text>
          </Btn>
        )}
        {note && <Text style={styles.rowNote} accessibilityLiveRegion="polite">{note}</Text>}
      </View>
    );
  }

  return (
    <View>
      {available && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          disabled={busy}
          onPress={run}
          style={({ pressed }) => [styles.chip, { opacity: busy ? 0.5 : pressed ? 0.7 : 1 }]}
        >
          <Icon name="video" size={18} color="#FFF4E0" />
          <Text style={styles.chipText}>+{reward}</Text>
        </Pressable>
      )}
      {note && (
        <View style={styles.bubble} accessibilityLiveRegion="polite">
          <Text style={styles.bubbleText}>{note}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Sized and lipped like the coin pill beside it, in the blue of the ad button in the shop.
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 22,
    backgroundColor: '#3B7BE0',
    borderWidth: 2,
    borderColor: '#5C97F0',
    borderBottomWidth: 5,
    borderBottomColor: '#1D3F8A',
    ...drop,
  },
  chipText: { fontFamily: fonts.display, fontSize: 18, color: '#FFC93C' },
  bubble: {
    position: 'absolute',
    top: 52,
    right: 0,
    width: 240,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#3BD16F',
    zIndex: 10,
    ...drop,
  },
  bubbleText: { fontFamily: fonts.black, fontSize: 13, color: '#0B3318', textAlign: 'center' },
  rowWrap: { gap: 6 },
  rowFace: { justifyContent: 'flex-start', gap: 10 },
  rowTitle: { flex: 1, fontFamily: fonts.black, fontSize: 15, color: '#FFF4E0' },
  rowValue: { fontFamily: fonts.display, fontSize: 18, color: '#FFC93C' },
  rowNote: { fontFamily: fonts.bold, fontSize: 13, color: '#3BD16F', textAlign: 'center' },
});
