import { Platform } from 'react-native';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { api } from './api';

let lastRegisteredToken: string | null = null;
let notificationsModule: typeof import('expo-notifications') | null = null;

const isExpoGoAndroid =
  Platform.OS === 'android' &&
  (Constants.appOwnership === 'expo' ||
    (Constants as unknown as { executionEnvironment?: string }).executionEnvironment === 'storeClient');

async function getNotifications() {
  if (Platform.OS === 'web' || isExpoGoAndroid) return null;
  if (!notificationsModule) {
    notificationsModule = await import('expo-notifications');
  }
  return notificationsModule;
}

export function configureNotificationHandler() {
  if (Platform.OS === 'web' || isExpoGoAndroid) return;
  void getNotifications().then((Notifications) => {
    if (!Notifications) return;
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  });
}

export function addNotificationTapListener(onType: (type: string) => void): () => void {
  if (Platform.OS === 'web' || isExpoGoAndroid) return () => {};
  let removed = false;
  let subscription: { remove: () => void } | null = null;

  void getNotifications().then((Notifications) => {
    if (!Notifications || removed) return;
    subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const type = response?.notification?.request?.content?.data?.type;
      if (typeof type === 'string') {
        onType(type);
      }
    });
  });

  return () => {
    removed = true;
    subscription?.remove();
  };
}

export async function registerForPushNotifications(): Promise<string | null> {
  if (Platform.OS === 'web' || isExpoGoAndroid || !Device.isDevice) {
    return null;
  }

  try {
    const Notifications = await getNotifications();
    if (!Notifications) return null;

    const { status: existing } = await Notifications.getPermissionsAsync();
    let finalStatus = existing;

    if (existing !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      return null;
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ||
      (Constants as unknown as { easConfig?: { projectId?: string } }).easConfig?.projectId;

    const tokenRes = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();

    const token = tokenRes.data;
    if (!token) return null;

    await api.post('/devices', {
      token,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      device_name: Device.modelName || `${Platform.OS} device`,
    });

    lastRegisteredToken = token;
    return token;
  } catch {
    // Non-fatal without EAS projectId configured.
    return null;
  }
}

export async function unregisterPushToken(): Promise<void> {
  if (!lastRegisteredToken) return;
  try {
    await api.delete('/devices', { data: { token: lastRegisteredToken } });
  } catch {
    // Ignore errors during logout.
  } finally {
    lastRegisteredToken = null;
  }
}
