import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { registerPushToken } from './api';

let registered = false;

/**
 * Ask for notification permission and send this device's Expo push token to
 * the server, so it can tell us when it's our turn. Silently does nothing on
 * simulators, in Expo Go on Android (no remote push since SDK 53) and before
 * an EAS project is set up.
 */
export async function registerForPush(): Promise<void> {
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
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await registerPushToken({ token });
    registered = true;
  } catch (e) {
    console.warn('Push registration skipped', e);
  }
}
