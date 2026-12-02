import { minStake, type Sponsor, stakeShares, winnings } from '@bao/engine';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useT } from '@/i18n';
import { percent } from '@/game/settingsText';
import { AdCoinsButton } from '@/monetize/AdCoins';
import { useAccount } from '@/online/account';
import { fonts, useTheme } from '@/theme';
import { Btn } from '@/ui/Btn';
import { Chip } from '@/ui/Panel';
import { Coin } from './Coin';

/**
 * The player's coins (null while loading), and whether they can cover `stake` (the lowest
 * table when not given).
 */
export function useStake(stake?: number): { coins: number | null; short: boolean } {
  const { wallet, walletLoaded, settings } = useAccount();
  // No saved wallet means a new player, who starts with the starting coins (the server agrees).
  const coins = wallet ? wallet.coins : walletLoaded ? settings.starterCoins : null;
  return { coins, short: coins !== null && coins < (stake ?? minStake(settings)) };
}

/**
 * The stake table the player picked, or the lowest if that table no longer exists (the
 * tables are a remote setting and can change while the app is open).
 */
export function useTable(picked: number): number {
  const { settings } = useAccount();
  return settings.stakeTables.includes(picked) ? picked : minStake(settings);
}

/**
 * The online table: pick a stake (tables you can't afford are greyed out), see what the winner
 * takes after the house cut and your balance, and a way to get coins when short.
 */
export function StakeNote({ stake, onChange, disabled }: { stake: number; onChange: (s: number) => void; disabled?: boolean }) {
  const t = useTheme();
  const tr = useT();
  const { coins, short } = useStake(stake);
  const { settings } = useAccount();
  return (
    <View style={[styles.card, { borderColor: short ? t.capture : t.border }]}>
      <Text style={[styles.label, { color: t.muted }]}>{tr('online.table')}</Text>
      <View style={styles.tables} accessibilityRole="radiogroup">
        {settings.stakeTables.map((s) => (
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
          <Text style={[styles.title, { color: t.text }]}>{tr('online.stake', { stake, win: winnings(stake, settings.rake) })}</Text>
          <Text style={[styles.sub, { color: short ? t.danger : t.muted }]}>
            {short ? tr('online.needCoins', { stake }) : coins === null ? ' ' : tr('online.youHave', { n: coins })}
          </Text>
        </View>
        {short && <Btn tone="green" size="sm" label={tr('online.getCoins')} onPress={() => router.push('/shop')} />}
      </View>
      {/* Short of coins: an ad tops them up right here, without leaving the table. */}
      {short && <AdCoinsButton />}
      <Text style={[styles.cut, { color: t.muted }]}>{tr('online.cut', { cut: percent(settings.rake) })}</Text>
    </View>
  );
}

/**
 * Who puts the stakes in for an invite or challenge: each their own, the host both (a treat for
 * the friend), or the friend both (asked: they confirm before joining).
 */
export function SponsorPicker({ stake, sponsor, onChange, disabled }: { stake: number; sponsor: Sponsor; onChange: (s: Sponsor) => void; disabled?: boolean }) {
  const t = useTheme();
  const tr = useT();
  const { coins } = useStake();
  const shares = stakeShares(stake, sponsor);
  const short = coins !== null && coins < shares.host;
  return (
    <View style={styles.sponsor}>
      <Text style={[styles.label, { color: t.muted }]}>{tr('sponsor.title')}</Text>
      <View style={styles.tables} accessibilityRole="radiogroup">
        {(['each', 'host', 'guest'] as const).map((s) => (
          <Chip key={s} label={tr(`sponsor.${s}`)} on={s === sponsor} fill disabled={disabled} onPress={() => onChange(s)} />
        ))}
      </View>
      <Text style={[styles.sub, { color: short ? t.danger : t.muted }]}>
        {short ? tr('online.needCoins', { stake: shares.host }) : tr('sponsor.shares', { you: shares.host, friend: shares.guest })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sponsor: { gap: 8 },
  card: { borderWidth: 2, borderRadius: 20, padding: 14, gap: 10, backgroundColor: 'rgba(13,8,32,0.72)' },
  label: { fontSize: 12, fontFamily: fonts.black, letterSpacing: 1, textTransform: 'uppercase' },
  tables: { flexDirection: 'row', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontFamily: fonts.black },
  sub: { fontSize: 13, fontFamily: fonts.bold },
  cut: { fontSize: 12, fontFamily: fonts.bold },
});
