import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'mt_cache_v1:';

export interface CachedEntry<T> {
  data: T;
  etag?: string | null;
  syncedAt: string;
}

export async function readCache<T>(key: string): Promise<CachedEntry<T> | null> {
  try {
    const raw = await AsyncStorage.getItem(PREFIX + key);
    if (!raw) return null;
    return JSON.parse(raw) as CachedEntry<T>;
  } catch {
    return null;
  }
}

export async function writeCache<T>(
  key: string,
  data: T,
  etag?: string | null
): Promise<CachedEntry<T>> {
  const entry: CachedEntry<T> = {
    data,
    etag: etag ?? null,
    syncedAt: new Date().toISOString(),
  };
  try {
    await AsyncStorage.setItem(PREFIX + key, JSON.stringify(entry));
  } catch {
    // Non-fatal: app keeps working with live data.
  }
  return entry;
}

export async function clearOfflineCache(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const mine = keys.filter((k) => k.startsWith(PREFIX));
    if (mine.length > 0) {
      await Promise.all(mine.map((k) => AsyncStorage.removeItem(k)));
    }
  } catch {
    // Ignore storage clear errors during logout.
  }
}
