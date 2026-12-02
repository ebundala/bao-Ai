import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { track } from '@/monitoring/analytics';
import { inviteFromReferrer } from './share';

const CHECKED_KEY = 'bao.installReferrerChecked';

/**
 * A new player who installed Bao from an invite page's Google Play button: on the first launch,
 * open that invite's join screen. Google Play keeps the referrer for the install; checked once.
 */
export function useInstallReferrer(): void {
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let cancelled = false;
    (async () => {
      if (await AsyncStorage.getItem(CHECKED_KEY)) return;
      await AsyncStorage.setItem(CHECKED_KEY, '1');
      const code = inviteFromReferrer(await Application.getInstallReferrerAsync().catch(() => null));
      if (!code || cancelled) return;
      track('install referrer', { invite: true });
      router.push({ pathname: '/join/[code]', params: { code } });
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
}
