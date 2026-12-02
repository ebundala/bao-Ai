import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { useT } from '@/i18n';
import { track } from '@/monitoring/analytics';
import { errorText, joinInvite } from '@/online/api';
import { ensureSignedIn } from '@/online/firebase';
import { useAccount } from '@/online/account';
import { registerForPush } from '@/online/push';
import { playStoreLink } from '@/online/share';
import { fonts, useTheme } from '@/theme';
import { Btn, Icon, Screen } from '@/ui';

/** Opened from an invite link (bao://join/CODE or https://…/join/CODE) or the code box. */
export default function JoinScreen() {
  const t = useTheme();
  const tr = useT();
  const { code } = useLocalSearchParams<{ code: string }>();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const { settings, settingsLive } = useAccount();
  // Android visitors on the web: offer the app first (when it's live on Google Play), or the browser.
  const androidWeb = Platform.OS === 'web' && typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
  const [inBrowser, setInBrowser] = useState(false);
  const offerApp = androidWeb && !inBrowser && settings.installPromptAndroid === 1;
  // On Android web, wait for the live settings before joining, so the offer isn't skipped.
  const ready = !androidWeb || settingsLive || inBrowser;

  // The host asked this player to cover both stakes: they say yes before any coins move.
  const [confirm, setConfirm] = useState<{ cost: number; name: string } | null>(null);
  const join = (accept: boolean) => {
    setConfirm(null);
    setError(null);
    ensureSignedIn()
      .then(() => joinInvite({ code, accept }))
      .then(({ gameId }) => {
        track('invite joined', { sponsored: accept });
        registerForPush();
        router.replace({ pathname: '/online/[gameId]', params: { gameId } });
      })
      .catch((e) => {
        const details = (e as { details?: { confirm?: boolean; cost?: number; hostName?: string | null } }).details;
        if (details?.confirm) setConfirm({ cost: details.cost ?? 0, name: details.hostName || tr('inbox.aFriend') });
        else setError(errorText(e));
      });
  };

  useEffect(() => {
    if (started.current || !code || !ready || offerApp) return;
    started.current = true;
    join(false);
  }, [code, ready, offerApp]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Screen sky="teal" scroll={false}>
      <Stack.Screen options={{ title: tr('join.title') }} />
      <View style={styles.page}>
        <View style={styles.badge}>
          <Icon name="friends" size={48} color="#FFF4E0" stroke={2} />
        </View>
        {confirm ? (
          <>
            <Text style={[styles.joining, { color: t.text }]}>{tr('join.confirmTitle', { name: confirm.name })}</Text>
            <Text style={[styles.error, { color: t.muted }]}>{tr('join.confirmBody', { cost: confirm.cost })}</Text>
            <Btn tone="gold" size="lg" label={tr('join.confirmPay', { cost: confirm.cost })} onPress={() => join(true)} />
            <Btn tone="ghost" label={tr('join.confirmNo')} onPress={() => router.replace('/')} />
          </>
        ) : offerApp ? (
          <>
            <Text style={[styles.joining, { color: t.text }]}>{tr('join.getApp', { code })}</Text>
            <Btn
              tone="gold"
              size="lg"
              icon="play"
              label={tr('join.googlePlay')}
              onPress={() => {
                track('install prompt', { choice: 'play' });
                Linking.openURL(playStoreLink(code));
              }}
            />
            <Btn
              tone="ghost"
              label={tr('join.inBrowser')}
              onPress={() => {
                track('install prompt', { choice: 'browser' });
                setInBrowser(true);
              }}
            />
          </>
        ) : error ? (
          <>
            <Text style={[styles.error, { color: t.text }]}>{error}</Text>
            <Btn tone="gold" size="lg" label={tr('join.tryAnother')} onPress={() => router.replace('/friends')} />
          </>
        ) : (
          <>
            <ActivityIndicator size="large" color={t.teal} />
            <Text style={[styles.joining, { color: t.text }]} accessibilityLiveRegion="polite">
              {tr('join.joining', { code })}
            </Text>
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 18 },
  badge: {
    width: 96,
    height: 96,
    borderRadius: 26,
    backgroundColor: '#8B5A2B',
    borderBottomWidth: 6,
    borderBottomColor: '#4A2509',
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: { fontSize: 18, fontFamily: fonts.black, textAlign: 'center' },
  joining: { fontSize: 22, fontFamily: fonts.display, textAlign: 'center' },
});
