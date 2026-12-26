import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import { readCache, writeCache } from '@/lib/cache';
import { TimetableSlotItem } from '@/components/timetable/TimetableCard';

const DB_NAME = 'atasc_timetable.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS timetable_slots (
          cache_key TEXT NOT NULL,
          slot_id INTEGER NOT NULL,
          payload TEXT NOT NULL,
          PRIMARY KEY (cache_key, slot_id)
        );
        CREATE TABLE IF NOT EXISTS sync_meta (
          cache_key TEXT PRIMARY KEY,
          etag TEXT,
          synced_at TEXT NOT NULL
        );
      `);
      return db;
    })();
  }
  return dbPromise;
}

export interface StoredTimetable {
  slots: TimetableSlotItem[];
  etag: string | null;
  syncedAt: string;
}

export async function readOfflineTimetable(cacheKey: string): Promise<StoredTimetable | null> {
  if (Platform.OS === 'web') {
    const fallback = await readCache<{ slots: TimetableSlotItem[] }>(cacheKey);
    if (!fallback) return null;
    return {
      slots: fallback.data.slots || [],
      etag: fallback.etag ?? null,
      syncedAt: fallback.syncedAt,
    };
  }

  try {
    const db = await getDb();
    const meta = await db.getFirstAsync<{ etag: string | null; synced_at: string }>(
      'SELECT etag, synced_at FROM sync_meta WHERE cache_key = ?',
      cacheKey
    );
    if (!meta) return null;

    const rows = await db.getAllAsync<{ payload: string }>(
      'SELECT payload FROM timetable_slots WHERE cache_key = ?',
      cacheKey
    );

    const slots = rows
      .map((r) => {
        try {
          return JSON.parse(r.payload) as TimetableSlotItem;
        } catch {
          return null;
        }
      })
      .filter((s): s is TimetableSlotItem => s !== null);

    return {
      slots,
      etag: meta.etag,
      syncedAt: meta.synced_at,
    };
  } catch {
    return null;
  }
}

export async function saveOfflineTimetable(
  cacheKey: string,
  slots: TimetableSlotItem[],
  etag?: string | null
): Promise<StoredTimetable> {
  const syncedAt = new Date().toISOString();

  if (Platform.OS === 'web') {
    await writeCache(cacheKey, { slots, count: slots.length }, etag);
    return { slots, etag: etag ?? null, syncedAt };
  }

  try {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM timetable_slots WHERE cache_key = ?', cacheKey);
      for (const slot of slots) {
        await db.runAsync(
          'INSERT OR REPLACE INTO timetable_slots (cache_key, slot_id, payload) VALUES (?, ?, ?)',
          cacheKey,
          slot.id,
          JSON.stringify(slot)
        );
      }
      await db.runAsync(
        'INSERT OR REPLACE INTO sync_meta (cache_key, etag, synced_at) VALUES (?, ?, ?)',
        cacheKey,
        etag ?? null,
        syncedAt
      );
    });
  } catch {
    // Non-fatal: app keeps working with live API data.
  }

  return { slots, etag: etag ?? null, syncedAt };
}

export async function clearOfflineTimetableDb(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const db = await getDb();
    await db.execAsync('DELETE FROM timetable_slots; DELETE FROM sync_meta;');
  } catch {
    // Ignore cleanup errors during logout.
  }
}
