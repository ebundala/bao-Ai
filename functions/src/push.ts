import { VariantId, variants } from '@bao/engine';
import { getMessaging } from 'firebase-admin/messaging';

/** Expo push tokens look like ExponentPushToken[xxxx] (or ExpoPushToken[xxxx]). */
export const isExpoPushToken = (t: unknown): t is string =>
  typeof t === 'string' && t.length < 200 && /^Expo(nent)?PushToken\[[^\]]+\]$/.test(t);

/** An FCM registration token (Android devices): long, from a small alphabet. */
export const isFcmToken = (t: unknown): t is string =>
  typeof t === 'string' && t.length >= 100 && t.length <= 4096 && /^[A-Za-z0-9_:-]+$/.test(t);

/** A token the server can send to: Expo (iOS) or FCM (Android). */
export const isPushToken = (t: unknown): t is string => isExpoPushToken(t) || isFcmToken(t);

/** Keep the newest few tokens per user (one per device). */
export const MAX_TOKENS = 5;
export function addToken(tokens: string[] | undefined, token: string): string[] {
  return [token, ...(tokens ?? []).filter((t) => t !== token)].slice(0, MAX_TOKENS);
}

export interface PushMessage {
  to: string[];
  title: string;
  body: string;
  sound: 'default';
  /** The app opens `url` when the notification is tapped. */
  data: { url: string };
}

const title = (variant: VariantId) => variants[variant]?.name ?? 'Bao';

export function yourTurnMessage(tokens: string[], gameId: string, variant: VariantId): PushMessage {
  return { to: tokens, title: title(variant), body: 'Your turn!', sound: 'default', data: { url: `/online/${gameId}` } };
}

export function friendJoinedMessage(tokens: string[], gameId: string, variant: VariantId): PushMessage {
  return {
    to: tokens,
    title: title(variant),
    body: 'Your friend joined. Let’s play!',
    sound: 'default',
    data: { url: `/online/${gameId}` },
  };
}

export function rematchMessage(tokens: string[], gameId: string, variant: VariantId): PushMessage {
  return { to: tokens, title: title(variant), body: 'Rematch on! Your move?', sound: 'default', data: { url: `/online/${gameId}` } };
}

/** The opponent asked for a rematch; tapping opens the finished game, where it can be accepted. */
export function rematchAskedMessage(tokens: string[], gameId: string, variant: VariantId, name: string | undefined): PushMessage {
  const who = name?.trim() || 'Your opponent';
  return { to: tokens, title: title(variant), body: `${who} wants a rematch!`, sound: 'default', data: { url: `/online/${gameId}` } };
}

/** The friend turned the challenge down; tapping opens the app (the bell says who). */
export function challengeDeclinedMessage(tokens: string[], name: string | undefined, variant: VariantId): PushMessage {
  const who = name?.trim() || 'Your friend';
  return { to: tokens, title: title(variant), body: `${who} can’t play right now.`, sound: 'default', data: { url: '/' } };
}

/**
 * Best-effort send: Expo tokens through Expo's push service, FCM tokens straight to Firebase
 * Cloud Messaging. Never throws: a failed notification must not fail the move that triggered it.
 */
export async function sendPush(message: PushMessage | null): Promise<void> {
  if (!message || message.to.length === 0) return;
  if (process.env.FUNCTIONS_EMULATOR === 'true') return; // no real pushes from local emulators
  const expo = message.to.filter(isExpoPushToken);
  const fcm = message.to.filter((t) => !isExpoPushToken(t) && isFcmToken(t));
  await Promise.all([expo.length ? sendExpo({ ...message, to: expo }) : null, fcm.length ? sendFcm(fcm, message) : null]);
}

async function sendExpo(message: PushMessage): Promise<void> {
  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(message),
    });
    if (!res.ok) console.warn('push failed', res.status, await res.text());
  } catch (e) {
    console.warn('push failed', e);
  }
}

/**
 * The FCM message for Android, in the shape expo-notifications reads: a high-priority data
 * message with title, message and the data as JSON in `body`. The app's notification service
 * shows it (in the background too, even when the app was closed) and a tap opens `url`.
 */
export function fcmPayload(tokens: string[], message: PushMessage) {
  return {
    tokens,
    data: {
      title: message.title,
      message: message.body,
      body: JSON.stringify(message.data),
      channelId: 'default',
      sound: 'default',
    },
    android: { priority: 'high' as const, ttl: 3_600_000 },
  };
}

async function sendFcm(tokens: string[], message: PushMessage): Promise<void> {
  try {
    const res = await getMessaging().sendEachForMulticast(fcmPayload(tokens, message));
    if (res.failureCount) console.warn('fcm push failed for', res.failureCount, 'of', tokens.length);
  } catch (e) {
    console.warn('fcm push failed', e);
  }
}

export function challengeMessage(tokens: string[], code: string, from: string, variant: VariantId): PushMessage {
  return {
    to: tokens,
    title: title(variant),
    body: `${from} challenges you to a game!`,
    sound: 'default',
    data: { url: `/join/${code}` },
  };
}
