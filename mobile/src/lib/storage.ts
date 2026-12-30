import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'mt_sanctum_token';
let memoryToken: string | null = null;
let tokenHydrated = false;

export async function getToken(): Promise<string | null> {
  if (tokenHydrated) {
    return memoryToken;
  }
  if (Platform.OS === 'web') {
    tokenHydrated = true;
    return memoryToken;
  }
  const stored = await SecureStore.getItemAsync(TOKEN_KEY);
  memoryToken = stored;
  tokenHydrated = true;
  return stored;
}

export async function setToken(token: string): Promise<void> {
  memoryToken = token;
  tokenHydrated = true;
  if (Platform.OS === 'web') {
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, token, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function clearToken(): Promise<void> {
  memoryToken = null;
  tokenHydrated = true;
  if (Platform.OS === 'web') {
    return;
  }
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}
