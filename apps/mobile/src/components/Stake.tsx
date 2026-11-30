import { MIN_STAKE, STAKE_TABLES, STARTER_COINS, Stake, winnings } from '@bao/engine';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useT } from '@/i18n';
import { useAccount } from '@/online/account';
import { fonts, useTheme } from '@/theme';
import { Btn } from '@/ui/Btn';
import { Chip } from '@/ui/Panel';
import { Coin } from './Coin';

/**
 * The player's coins (null while loading), and whether they can cover `stake` (the lowest
 * table when not given).
 */
export function useStake(stake: number = MIN_STAKE): { coins: number | null; short: boolean } {
  const { wallet, walletLoaded } = useAccount();
  // No saved wallet means a new player, who starts with STARTER_COINS (the server agrees).
  const coins = wallet ? wallet.coins : walletLoaded ? STARTER_COINS : null;
  return { coins, short: coins !== null && coins < stake };
}

/**
 * The online table: pick a stake (tables you can't afford are greyed out), see what the winner
 * takes after the house cut and your balance, and a way to get coins when short.
 */
export function StakeNote({ stake, onChange, disabled }: { stake: Stake; onChange: (s: Stake) => void; disabled?: boolean }) {
  const t = useTheme();
  const tr = useT();
  const { coins, short } = useStake(stake);
  return (
    <View style={[styles.card, { borderColor: short ? t.capture : t.border }]}>
      <Text style={[styles.label, { color: t.muted }]}>{tr('online.table')}</Text>
      <View style={styles.tables} accessibilityRole="radiogroup">
        {STAKE_TABLES.map((s) => (
          <Chip
            key={s}
            label={String(s)}
            on={s === stake}
            fill
            disabled={disabled || (coins !== null && coins < s && s !== stake)}
            onPress={() => onChange(s)}
          />
        ))}
      </View>
      <View style={styles.row}>
        <Coin size={30} />
        <View style={styles.text}>
          <Text style={[styles.title, { color: t.text }]}>{tr('online.stake', { stake, win: winnings(stake) })}</Text>
          <Text style={[styles.sub, { color: short ? t.danger : t.muted }]}>
            {short ? tr('online.needCoins', { stake }) : coins === null ? ' ' : tr('online.youHave', { n: coins })}
          </Text>
        </View>
        {short && <Btn tone="green" size="sm" label={tr('online.getCoins')} onPress={() => router.push('/shop')} />}
      </View>
      <Text style={[styles.cut, { color: t.muted }]}>{tr('online.cut')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 2, borderRadius: 20, padding: 14, gap: 10, backgroundColor: 'rgba(13,8,32,0.72)' },
  label: { fontSize: 12, fontFamily: fonts.black, letterSpacing: 1, textTransform: 'uppercase' },
  tables: { flexDirection: 'row', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontFamily: fonts.black },
  sub: { fontSize: 13, fontFamily: fonts.bold },
  cut: { fontSize: 12, fontFamily: fonts.bold },
});
