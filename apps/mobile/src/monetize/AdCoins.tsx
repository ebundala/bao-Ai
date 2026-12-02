import { minStake } from '@bao/engine';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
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
 * Watch an ad for coins, from wherever coins are shown: a full-width button (below the game
 * picker on the home screen, and at the tables when short).
 */
export function AdCoinsButton({ size = 'sm' }: { size?: 'sm' | 'md' }) {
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

  return (
    <View style={styles.wrap}>
      {available && (
        <Btn tone="blue" size={size} disabled={busy} onPress={run} a11yLabel={`${tr('shop.watchAd')}, +${reward}`} faceStyle={styles.face}>
          <Icon name="video" size={20} color="#FFF4E0" />
          <Text style={styles.title}>{tr('shop.watchAd')}</Text>
          <Text style={styles.value}>+{reward}</Text>
        </Btn>
      )}
      {/* Floats above the button: below it, the home screen's tab bar would cover it. */}
      {note && (
        <View style={styles.note} accessibilityLiveRegion="polite">
          <Text style={styles.noteText}>{note}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { zIndex: 10 },
  face: { justifyContent: 'flex-start', gap: 10 },
  title: { flex: 1, fontFamily: fonts.black, fontSize: 15, color: '#FFF4E0' },
  value: { fontFamily: fonts.display, fontSize: 18, color: '#FFC93C' },
  note: { position: 'absolute', bottom: '100%', left: 12, right: 12, marginBottom: 8, padding: 10, borderRadius: 12, backgroundColor: '#3BD16F', ...drop },
  noteText: { fontFamily: fonts.black, fontSize: 13, color: '#0B3318', textAlign: 'center' },
});
