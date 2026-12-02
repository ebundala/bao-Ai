import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { registerPushToken } from './api';

let registered = false;

/**
 * Ask for notification permission and send this device's push token (FCM on Android,
 * Expo on iOS) to the server, so it can tell us when it's our turn. Silently does nothing on
 * simulators, in Expo Go on Android (no remote push since SDK 53) and before
 * an EAS project is set up.
 */
export async function registerForPush({ ask = true }: { ask?: boolean } = {}): Promise<void> {
  if (registered || !Device.isDevice) return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return;
  try {
    if (Platform.OS === 'android') {
      // Must exist before asking for a token (and before the Android 13+ prompt).
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Game turns',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    // `ask: false` registers only if the player already allowed notifications (no prompt).
    if (status !== 'granted' && ask) status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return;
    // Android: the device's FCM token, which the server sends to directly (Firebase Cloud
    // Messaging delivers in the background too). iOS: an Expo push token, sent through Expo.
    const token =
      Platform.OS === 'android'
        ? (await Notifications.getDevicePushTokenAsync()).data
        : (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await registerPushToken({ token });
    registered = true;
  } catch (e) {
    console.warn('Push registration skipped', e);
  }
}
