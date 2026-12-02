import { type Friend, type Invitable, minStake, type Sponsor, type VariantId } from '@bao/engine';
import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { VARIANTS } from '@/game/variants';
import { LangSetting, useI18n } from '@/i18n';
import { analyticsAvailable, analyticsEnabled, setAnalyticsEnabled, track } from '@/monitoring/analytics';
import { useAccount } from '@/online/account';
import { googleAvailable, linkGoogle, signOutAccount, switchToGoogle } from '@/online/link';
import { connectPlayGames, playGamesAvailable } from '@/online/playGames';
import { confirm } from '@/ui/confirm';
import { challengeFriend, claimDailyBonus, errorText, removeFriend, setName, setPrivacy, watchFriends } from '@/online/api';
import * as Clipboard from 'expo-clipboard';
import { addNews } from '@/online/news';
import { fonts, useTheme } from '@/theme';
import { Body, Btn, Chip, field, Heading, Icon, Label, Panel, Screen } from '@/ui';
import { Coin } from '@/components/Coin';
import { SponsorPicker, useStake } from '@/components/Stake';

export default function ProfileScreen() {
  const t = useTheme();
  const { coins: stakeCoins } = useStake();
  const { t: tr, setting, setLanguage } = useI18n();
  const { uid, profile, wallet, online, auth, setPlayGames, settings: gameSettings } = useAccount();
  const [stats, setStats] = useState(analyticsEnabled);
  const [name, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [challengeVariant, setChallengeVariant] = useState<VariantId>(VARIANTS[0]!.id);
  const [challengeSponsor, setChallengeSponsor] = useState<Sponsor>('each');
  // Shown as chosen straight away; the server's copy follows through the profile.
  const [privacyPick, setPrivacyPick] = useState<Invitable | null>(null);
  const invitable: Invitable = privacyPick ?? profile?.invitable ?? 'everyone';
  const changePrivacy = (value: Invitable) => {
    setPrivacyPick(value);
    setPrivacy({ invitable: value }).catch((e) => {
      setPrivacyPick(null);
      setMessage(errorText(e));
    });
  };

  useEffect(() => setDraft(profile?.name ?? ''), [profile?.name]);
  useEffect(() => (uid ? watchFriends(uid, setFriends) : undefined), [uid]);

  // Language and privacy settings work offline too.
  const settings = (
    <Panel>
      <Heading>{tr('settings.title')}</Heading>
      <Label>{tr('settings.language')}</Label>
      <View style={styles.segment} accessibilityRole="radiogroup">
        {(
          [
            ['auto', tr('settings.auto')],
            ['en', 'English'],
            ['sw', 'Kiswahili'],
          ] as [LangSetting, string][]
        ).map(([value, label]) => (
          <Chip key={value} label={label} on={setting === value} onPress={() => setLanguage(value)} />
        ))}
      </View>
      {analyticsAvailable && (
        <View style={styles.switchRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Body>{tr('settings.analytics')}</Body>
            <Body muted>{tr('settings.analyticsHelp')}</Body>
          </View>
          <Switch
            value={stats}
            accessibilityLabel={tr('settings.analytics')}
            trackColor={{ false: '#3A2260', true: '#3BD16F' }}
            thumbColor="#FFF4E0"
            onValueChange={(on) => {
              setAnalyticsEnabled(on);
              setStats(on);
            }}
          />
        </View>
      )}
      {online && uid && (
        <>
          {/* Direct challenges: who may find this player by search and challenge them. */}
          <Label>{tr('privacy.title')}</Label>
          <View style={styles.segment} accessibilityRole="radiogroup">
            {(['everyone', 'friends', 'none'] as Invitable[]).map((value) => (
              <Chip key={value} label={tr(`privacy.${value}`)} on={invitable === value} onPress={() => changePrivacy(value)} />
            ))}
          </View>
          <Body muted>{tr('privacy.help')}</Body>
          <View style={styles.switchRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <Body>{tr('profile.playerId')}</Body>
              <Body muted selectable>{uid}</Body>
            </View>
            <Btn
              tone="plum"
              size="sm"
              label={tr('profile.copyId')}
              onPress={() => Clipboard.setStringAsync(uid).then(() => setMessage(tr('profile.idCopied')))}
            />
          </View>
        </>
      )}
    </Panel>
  );

  if (!online) {
    return (
      <Screen>
        <Stack.Screen options={{ title: tr('profile.title') }} />
        <Panel border={t.capture} style={styles.offline}>
          <Icon name="wifiOff" size={44} color={t.danger} stroke={2} />
          <Body style={{ textAlign: 'center' }}>{tr('profile.offline')}</Body>
        </Panel>
        {settings}
      </Screen>
    );
  }

  const run = async (fn: () => Promise<string | null>) => {
    setMessage(null);
    try {
      setMessage(await fn());
    } catch (e) {
      setMessage(errorText(e));
    }
  };

  // Link Google to this guest account; if that Google account already has Bao progress, offer
  // to switch to it (that's also how a player gets their account back on a new phone).
  const google = () =>
    run(async () => {
      if (!googleAvailable) return tr('account.unavailable');
      const res = await linkGoogle();
      if (res.kind === 'cancelled') return null;
      if (res.kind === 'linked') return tr('account.linkedDone');
      const ok = await confirm(tr('account.takenTitle'), tr('account.takenBody'), tr('account.switch'), tr('account.cancel'));
      if (!ok) return null;
      await switchToGoogle(res.credential);
      return tr('account.switched');
    });

  // Android: connect Play Games (asks before switching to an account it already belongs to).
  const playGames = () =>
    run(async () => {
      const ask = () => confirm(tr('account.takenTitle'), tr('account.takenBody'), tr('account.switch'), tr('account.cancel'));
      const res = await connectPlayGames(true, ask);
      if (res === 'linked' || res === 'switched') setPlayGames(true);
      if (res === 'linked') return tr('account.playGamesDone');
      if (res === 'switched') return tr('account.switched');
      if (res === 'signed-out') return tr('account.playGamesOff');
      return null;
    });

  const leave = () =>
    run(async () => {
      const ok = await confirm(tr('account.signOut'), tr('account.signOutBody'), tr('account.signOut'), tr('account.cancel'));
      if (ok) await signOutAccount();
      return null;
    });

  const save = () =>
    run(async () => {
      setSaving(true);
      try {
        const res = await setName({ name });
        return tr('profile.saved', { name: res.name });
      } finally {
        setSaving(false);
      }
    });

  // Creates an invite, notifies the friend, then waits for them on the invite screen.
  const challenge = (f: Friend) =>
    run(async () => {
      const { code } = await challengeFriend({ uid: f.uid, variant: challengeVariant, sponsor: challengeSponsor });
      router.push({ pathname: '/friends', params: { code, variant: challengeVariant } });
      return null;
    });

  const rated = VARIANTS.filter((v) => profile?.stats?.[v.id]);
  const initial = (profile?.name ?? name).trim().charAt(0).toUpperCase();

  return (
    <Screen scrollProps={{ keyboardShouldPersistTaps: 'handled' }}>
      <Stack.Screen options={{ title: tr('profile.title') }} />

      <Panel border={t.accent} style={styles.nameCard}>
        <View style={styles.portrait}>
          <View style={styles.portraitInner}>
            {initial ? <Text style={styles.initial}>{initial}</Text> : <Icon name="user" size={30} color={t.accent} />}
          </View>
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <Label>{tr('profile.name')}</Label>
          <TextInput
            value={name}
            onChangeText={setDraft}
            maxLength={20}
            accessibilityLabel={tr('profile.name')}
            style={[field, styles.nameInput]}
          />
        </View>
        <Btn tone="gold" size="sm" label={tr('profile.save')} disabled={saving || name.trim() === profile?.name} onPress={save} />
      </Panel>

      <Panel style={styles.coinsCard}>
        <Coin size={40} />
        <View style={{ flex: 1 }}>
          <Label>{tr('profile.coins')}</Label>
          <Text style={styles.big}>{stakeCoins ?? '…'}</Text>
        </View>
        <Btn
          tone="green"
          size="md"
          label={tr('profile.daily')}
          onPress={() =>
            run(async () => {
              const { coins, reward, streak } = await claimDailyBonus({});
              track('daily bonus', { reward, streak });
              const text = tr('profile.dailyDone', { reward, streak, n: coins });
              addNews('daily', text);
              return text;
            })
          }
        />
      </Panel>

      {online && auth && (
        <Panel>
          <Heading>{tr('account.title')}</Heading>
          {auth.anonymous ? (
            <>
              <Body muted>{tr('account.guest')}</Body>
              <Btn tone="blue" size="md" icon="globe" label={tr('account.google')} onPress={google} />
            </>
          ) : (
            <>
              <Body>{tr('account.linked', { email: auth.email ?? 'Google' })}</Body>
              <Btn tone="ghost" size="sm" label={tr('account.signOut')} onPress={leave} />
            </>
          )}
          {playGamesAvailable &&
            (auth.playGames ? (
              <Body muted>{tr('account.playGamesOn')}</Body>
            ) : (
              <Btn tone="green" size="md" icon="play" label={tr('account.playGames')} onPress={playGames} />
            ))}
        </Panel>
      )}

      {message && <Text style={[styles.message, { color: t.teal }]} accessibilityLiveRegion="polite">{message}</Text>}

      <Panel>
        <Heading>{tr('profile.ratings')}</Heading>
        {rated.length === 0 ? (
          <Body muted>{tr('profile.noRatings')}</Body>
        ) : (
          <View style={styles.ratings}>
            {rated.map((v) => {
              const st = profile!.stats[v.id]!;
              return (
                <View key={v.id} style={styles.rating}>
                  <Text numberOfLines={1} style={[styles.ratingGame, { color: '#E6D9FF' }]}>{v.title}</Text>
                  <Text style={[styles.ratingValue, { color: t.accent }]}>{profile!.ratings[v.id]}</Text>
                  <Text style={[styles.record, { color: t.muted }]}>
                    {tr(st.drawn ? 'profile.recordDraws' : 'profile.record', {
                      w: st.won,
                      l: st.played - st.won - st.drawn,
                      d: st.drawn,
                    })}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </Panel>

      <Panel>
        <Heading>{tr('profile.friends')}</Heading>
        {friends.length === 0 ? (
          <Body muted>{tr('profile.noFriends')}</Body>
        ) : (
          <>
            <View style={styles.chips}>
              {VARIANTS.map((v) => (
                <Chip key={v.id} label={v.title} on={v.id === challengeVariant} onPress={() => setChallengeVariant(v.id)} />
              ))}
            </View>
            {/* Challenges are at the lowest table. */}
            <SponsorPicker stake={minStake(gameSettings)} sponsor={challengeSponsor} onChange={setChallengeSponsor} />
            {friends.map((f) => (
              <View key={f.uid} style={styles.friendRow}>
                <View style={styles.friendTile}>
                  <Text style={styles.friendInitial}>{f.name.trim().charAt(0).toUpperCase() || '?'}</Text>
                </View>
                <Text numberOfLines={1} style={[styles.friendName, { color: t.text }]}>{f.name}</Text>
                <Btn tone="teal" size="sm" label={tr('profile.challenge')} a11yLabel={tr('profile.challengeLabel', { name: f.name })} onPress={() => challenge(f)} />
                <Btn
                  tone="ghost"
                  size="sm"
                  label={tr('profile.remove')}
                  a11yLabel={tr('profile.removeLabel', { name: f.name })}
                  onPress={() => run(async () => (await removeFriend({ uid: f.uid }), null))}
                />
              </View>
            ))}
          </>
        )}
      </Panel>

      {settings}
    </Screen>
  );
}

const styles = StyleSheet.create({
  offline: { alignItems: 'center', paddingVertical: 24 },
  nameCard: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  portrait: { width: 68, height: 68, borderRadius: 20, backgroundColor: '#F59A0B', alignItems: 'center', justifyContent: 'center' },
  portraitInner: { width: 58, height: 58, borderRadius: 16, backgroundColor: '#2A1846', alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: fonts.display, fontSize: 30, color: '#FFC93C' },
  nameInput: { fontFamily: fonts.display, fontSize: 18, minHeight: 46 },
  coinsCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  big: { fontSize: 32, fontFamily: fonts.display, color: '#FFC93C' },
  message: { fontFamily: fonts.black, textAlign: 'center' },
  ratings: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rating: { flexGrow: 1, flexBasis: '45%', padding: 12, borderRadius: 16, backgroundColor: '#2E1A52', borderWidth: 2, borderColor: '#4B2C78' },
  ratingGame: { fontFamily: fonts.black, fontSize: 12 },
  ratingValue: { fontFamily: fonts.display, fontSize: 28 },
  record: { fontFamily: fonts.bold, fontSize: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  friendRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52 },
  friendTile: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#3A2260', alignItems: 'center', justifyContent: 'center' },
  friendInitial: { fontFamily: fonts.display, fontSize: 18, color: '#FFF4E0' },
  friendName: { flex: 1, fontFamily: fonts.black, fontSize: 15 },
  segment: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
});
