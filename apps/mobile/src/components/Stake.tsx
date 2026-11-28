import { ONLINE_STAKE, STARTER_COINS } from '@bao/engine';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useT } from '@/i18n';
import { useAccount } from '@/online/account';
import { fonts, useTheme } from '@/theme';
import { Btn } from '@/ui/Btn';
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
    <View style={[styles.card, { borderColor: short ? t.capture : t.border }]}>
      <View style={styles.row}>
        <Coin size={30} />
        <View style={styles.text}>
          <Text style={[styles.title, { color: t.text }]}>
            {tr('online.stake', { stake: ONLINE_STAKE, pot: 2 * ONLINE_STAKE })}
          </Text>
          <Text style={[styles.sub, { color: short ? t.danger : t.muted }]}>
            {short ? tr('online.needCoins', { stake: ONLINE_STAKE }) : coins === null ? ' ' : tr('online.youHave', { n: coins })}
          </Text>
        </View>
        {short && <Btn tone="green" size="sm" label={tr('online.getCoins')} onPress={() => router.push('/shop')} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 2, borderRadius: 20, padding: 14, backgroundColor: 'rgba(13,8,32,0.72)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontFamily: fonts.black },
  sub: { fontSize: 13, fontFamily: fonts.bold },
});
