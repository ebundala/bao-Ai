import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { Platform, Share } from 'react-native';
import { t } from '@/i18n';

/** Link that opens the join screen: https on web, bao:// (or exp:// in Expo Go) on phones. */
export function joinLink(code: string): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/join/${code}`;
  const web = process.env.EXPO_PUBLIC_WEB_URL;
  return web ? `${web.replace(/\/$/, '')}/join/${code}` : Linking.createURL(`/join/${code}`);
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
