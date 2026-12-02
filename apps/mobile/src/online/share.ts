import * as Clipboard from 'expo-clipboard';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Linking from 'expo-linking';
import { Platform, Share } from 'react-native';
import { t } from '@/i18n';

/**
 * The web app's address. Invite links use it because messaging apps only make https links
 * tappable: the app claims /join/* on this domain (Android App Links and iOS Universal Links,
 * see app.json and public/.well-known), so the link opens the app when it's installed and the
 * web app otherwise.
 */
const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || 'https://bao-mancala.web.app').replace(/\/$/, '');

/** Link that opens the join screen (in the app if installed, else the web app). */
export function joinLink(code: string): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/join/${code}`;
  // Expo Go can't claim https links: use its own scheme while developing there.
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return Linking.createURL(`/join/${code}`);
  return `${WEB_URL}/join/${code}`;
}

/** The app's Play Store page, carrying the invite through the install (Google Play install referrer). */
export function playStoreLink(code: string): string {
  return `https://play.google.com/store/apps/details?id=com.ebundala.bao&referrer=${encodeURIComponent(`invite=${code}`)}`;
}

/** The invite code a Play Store install referrer carries ("invite=ABC234", maybe among utm_ fields). */
export function inviteFromReferrer(referrer: string | null | undefined): string | null {
  if (!referrer) return null;
  const m = /(?:^|&)invite=([A-Za-z0-9]{6})(?:&|$)/.exec(decodeURIComponent(referrer));
  return m ? m[1]!.toUpperCase() : null;
}

export function inviteMessage(code: string, gameTitle: string): string {
  return t('friends.message', { game: gameTitle, code, link: joinLink(code) });
}

/** Opens the share sheet (WhatsApp, SMS, …). Falls back to copying on desktop web. */
export function shareInvite(code: string, gameTitle: string): Promise<'shared' | 'copied'> {
  return shareText(inviteMessage(code, gameTitle));
}

/** Shares a message through the share sheet, or copies it where there is none. */
export async function shareText(message: string): Promise<'shared' | 'copied'> {
  if (Platform.OS === 'web') {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ text: message });
        return 'shared';
      } catch {
        // Cancelled or blocked: copy instead.
      }
    }
    await Clipboard.setStringAsync(message);
    return 'copied';
  }
  await Share.share({ message });
  return 'shared';
}
