import { isAppLink } from '@bao/engine';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function open(notification: Notifications.Notification) {
  // Our data rides in content.data; a plain FCM message carries it in the remote message.
  const trigger = notification.request.trigger as { remoteMessage?: { data?: Record<string, string> } } | null;
  const url = notification.request.content.data?.url ?? trigger?.remoteMessage?.data?.url;
  // Only follow links to our own game and invite screens.
  // Only follow links to our own screens: a game or invite, or a screen an announcement names.
  if (typeof url === 'string' && (/^\/(online|join)\/[A-Za-z0-9]+$/.test(url) || isAppLink(url))) router.push(url as `/online/${string}`);
  Notifications.clearLastNotificationResponse();
}

/** Opens the game when a "your turn" notification is tapped (including from a cold start). */
export function useNotificationRouting(): void {
  useEffect(() => {
    const last = Notifications.getLastNotificationResponse();
    if (last?.notification) open(last.notification);
    const sub = Notifications.addNotificationResponseReceivedListener((r) => open(r.notification));
    return () => sub.remove();
  }, []);
}
