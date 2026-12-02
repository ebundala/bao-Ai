import { isAppLink } from '@bao/engine';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

/** The online game on screen right now, if any: its notifications would only repeat the board. */
let openGame: string | null = null;

/** Our data rides in content.data; a plain FCM message carries it in the remote message. */
function urlOf(notification: Notifications.Notification): unknown {
  const trigger = notification.request.trigger as { remoteMessage?: { data?: Record<string, string> } } | null;
  return notification.request.content.data?.url ?? trigger?.remoteMessage?.data?.url;
}

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    // "Your turn" (or any news) about the game the player is looking at: stay quiet.
    const show = !(openGame && urlOf(notification) === `/online/${openGame}`);
    return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
  },
});

/** Call from the online game screen: while it's open, that game's notifications aren't shown. */
export function useOpenGame(gameId: string | undefined): void {
  useEffect(() => {
    if (!gameId) return;
    openGame = gameId;
    return () => {
      if (openGame === gameId) openGame = null;
    };
  }, [gameId]);
}

function open(notification: Notifications.Notification) {
  const url = urlOf(notification);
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
