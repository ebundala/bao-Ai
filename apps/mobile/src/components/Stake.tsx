import { ONLINE_STAKE, STARTER_COINS } from '@bao/engine';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '@/i18n';
import { useAccount } from '@/online/account';
import { useTheme } from '@/theme';
import { Coin } from './Coin';

/** The player's coins (null while loading), and whether they can cover an online game's stake. */
export function useStake(): { coins: number | null; short: boolean } {
  const { wallet, walletLoaded } = useAccount();
  // No saved wallet means a new player, who starts with STARTER_COINS (the server agrees).
  const coins = wallet ? wallet.coins : walletLoaded ? STARTER_COINS : null;
  return { coins, short: coins !== null && coins < ONLINE_STAKE };
}

/** "Entry 5 each · winner takes 10", your balance, and a way to get coins when short. */
export function StakeNote() {
  const t = useTheme();
  const tr = useT();
  const { coins, short } = useStake();
  return (
    <View style={[styles.card, { backgroundColor: t.card, borderColor: short ? t.capture : t.border }]}>
      <View style={styles.row}>
        <Coin size={30} />
        <View style={styles.text}>
          <Text style={[styles.title, { color: t.text }]}>
            {tr('online.stake', { stake: ONLINE_STAKE, pot: 2 * ONLINE_STAKE })}
          </Text>
          <Text style={{ color: short ? t.capture : t.muted, fontWeight: '700' }}>
            {short ? tr('online.needCoins', { stake: ONLINE_STAKE }) : coins === null ? ' ' : tr('online.youHave', { n: coins })}
          </Text>
        </View>
      </View>
      {short && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/shop')}
          style={({ pressed }) => [styles.get, { backgroundColor: t.accent, opacity: pressed ? 0.8 : 1 }]}
        >
          <Text style={styles.getText}>{tr('online.getCoins')}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 2, borderRadius: 16, padding: 14, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: '800' },
  get: { borderRadius: 999, paddingVertical: 12, alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  getText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
