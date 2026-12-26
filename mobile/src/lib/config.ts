import { Platform } from 'react-native';
import Constants from 'expo-constants';

function resolveDevBaseUrl(): string {
  // On Expo Go / physical devices, hostUri looks like "192.168.1.50:8081".
  // Reuse that host so the phone automatically hits Laravel on the same PC.
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as unknown as { manifest2?: { extra?: { expoGo?: { debuggerHost?: string } } } })
      .manifest2?.extra?.expoGo?.debuggerHost;

  if (Platform.OS !== 'web' && typeof hostUri === 'string' && hostUri.length > 0) {
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:8000/api/v1`;
    }
  }

  return Platform.OS === 'android'
    ? 'http://10.0.2.2:8000/api/v1'
    : 'http://localhost:8000/api/v1';
}

/**
 * Configure EXPO_PUBLIC_API_URL in .env for production cPanel URL,
 * e.g. https://timetable.yourcollege.edu/api/v1
 */
export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || resolveDevBaseUrl()
).replace(/\/+$/, '');

export const THEME = {
  bg: '#f5f7fb',
  card: '#ffffff',
  dark: '#142b4a',
  primary: '#142b4a',
  secondary: '#2563eb',
  accent: '#14b8a6',
  primaryLight: '#e8eef6',
  border: '#e2e8f0',
  text: '#172033',
  muted: '#64748b',
  danger: '#dc2626',
  dangerBg: '#fef2f2',
  success: '#16a34a',
  successBg: '#f0fdf4',
  warning: '#f59e0b',
  warningBg: '#fffbeb',
};
