import { readCache, writeCache } from '@/lib/cache';
import { TimetableSlotItem } from '@/components/timetable/TimetableCard';

export interface StoredTimetable {
  slots: TimetableSlotItem[];
  etag: string | null;
  syncedAt: string;
}

export async function readOfflineTimetable(cacheKey: string): Promise<StoredTimetable | null> {
  const fallback = await readCache<{ slots: TimetableSlotItem[] }>(cacheKey);
  if (!fallback) return null;
  return {
    slots: fallback.data.slots || [],
    etag: fallback.etag ?? null,
    syncedAt: fallback.syncedAt,
  };
}

export async function saveOfflineTimetable(
  cacheKey: string,
  slots: TimetableSlotItem[],
  etag?: string | null
): Promise<StoredTimetable> {
  const syncedAt = new Date().toISOString();
  await writeCache(cacheKey, { slots, count: slots.length }, etag);
  return { slots, etag: etag ?? null, syncedAt };
}

export async function clearOfflineTimetableDb(): Promise<void> {
  // Web uses AsyncStorage cache managed separately on logout.
}
