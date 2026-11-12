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
  const url = notification.request.content.data?.url;
  // Only follow links to our own game screens.
  if (typeof url === 'string' && url.startsWith('/online/')) router.push(url as `/online/${string}`);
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
