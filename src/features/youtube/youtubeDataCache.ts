import AsyncStorage from '@react-native-async-storage/async-storage';

import { splitIntoBatches } from '@/utils/splitIntoBatches';

import {
  buildCacheKey,
  findCurrentCacheKeys,
  findOutdatedCacheKeys,
  findUserCacheKeys,
  isCacheEntryExpired,
  isCacheEntryFresh,
  type CachedEntry,
} from './youtubeDataCacheKeys';

/** Entries read at once when sweeping, so no read nears Android's 2 MB limit per cursor. */
const SWEEP_READ_BATCH_SIZE = 10;

/**
 * On-device cache for data fetched from the YouTube API, so the app opens instantly and
 * spends less quota. Entries are versioned (see YOUTUBE_CACHE_SCHEMA_VERSION) and stored per
 * Google account.
 */

/** Accounts being erased or disconnected, whose late YouTube answers must not be cached. */
const userIdsWithBlockedCacheWrites = new Set<string>();

export function blockCacheWrites(userId: string): void {
  userIdsWithBlockedCacheWrites.add(userId);
}

export function allowCacheWrites(userId: string): void {
  userIdsWithBlockedCacheWrites.delete(userId);
}

export async function readCachedEntry<Value>(
  userId: string,
  entryName: string,
  isValidValue: (value: unknown) => value is Value,
): Promise<CachedEntry<Value> | null> {
  try {
    const serializedEntry = await AsyncStorage.getItem(buildCacheKey(userId, entryName));

    if (!serializedEntry) {
      return null;
    }

    const entry: unknown = JSON.parse(serializedEntry);
    // An entry past 30 days must not be used, even before the startup sweep deletes it.
    const isUsable =
      isCachedEntry(entry) && isValidValue(entry.value) && !isCacheEntryExpired(entry, Date.now());
    return isUsable ? (entry as CachedEntry<Value>) : null;
  } catch (error) {
    console.warn(`Could not read cached YouTube data "${entryName}"`, error);
    return null;
  }
}

export async function writeCachedEntry<Value>(
  userId: string,
  entryName: string,
  value: Value,
  storedAt: number = Date.now(),
): Promise<void> {
  if (userIdsWithBlockedCacheWrites.has(userId)) {
    return;
  }

  const entry: CachedEntry<Value> = { storedAt, value };

  try {
    await AsyncStorage.setItem(buildCacheKey(userId, entryName), JSON.stringify(entry));
  } catch (error) {
    console.warn(`Could not cache YouTube data "${entryName}"`, error);
  }
}

type LoadThroughCacheOptions<Value> = {
  userId: string;
  entryName: string;
  maxAgeMilliseconds: number;
  /** Skips the cache and always asks YouTube, e.g. on pull to refresh. */
  forceRefresh: boolean;
  isValidValue: (value: unknown) => value is Value;
  fetchFreshValue: () => Promise<Value>;
};

/** Returns the cached value while it is fresh, otherwise fetches it and caches the result. */
export async function loadThroughCache<Value>({
  userId,
  entryName,
  maxAgeMilliseconds,
  forceRefresh,
  isValidValue,
  fetchFreshValue,
}: LoadThroughCacheOptions<Value>): Promise<Value> {
  if (!forceRefresh) {
    const cachedEntry = await readCachedEntry(userId, entryName, isValidValue);

    if (cachedEntry && isCacheEntryFresh(cachedEntry, Date.now(), maxAgeMilliseconds)) {
      return cachedEntry.value;
    }
  }

  const freshValue = await fetchFreshValue();
  await writeCachedEntry(userId, entryName, freshValue);
  return freshValue;
}

/** Every key in the device storage the cache lives in, cached YouTube data or not. */
export async function listCachedEntryKeys(): Promise<readonly string[]> {
  return AsyncStorage.getAllKeys();
}

/** Deletes the given cache keys, as found with the key helpers in youtubeDataCacheKeys. */
export async function deleteCachedEntries(keys: string[]): Promise<void> {
  await AsyncStorage.multiRemove(keys);
}

/** Deletes cache entries left by older schema versions. Run once at startup. */
export async function deleteOutdatedCacheEntries(): Promise<void> {
  try {
    const outdatedKeys = findOutdatedCacheKeys(await AsyncStorage.getAllKeys());

    if (outdatedKeys.length > 0) {
      await AsyncStorage.multiRemove(outdatedKeys);
    }
  } catch (error) {
    console.warn('Could not delete outdated cached YouTube data', error);
  }
}

/**
 * Deletes cache entries stored more than 30 days ago, the longest YouTube's policies allow
 * keeping API data. Run once at startup; screens fetch what they need again.
 */
export async function deleteExpiredCacheEntries(now: number = Date.now()): Promise<void> {
  try {
    const cacheKeys = findCurrentCacheKeys(await AsyncStorage.getAllKeys());
    const expiredKeys: string[] = [];

    for (const batch of splitIntoBatches(cacheKeys, SWEEP_READ_BATCH_SIZE)) {
      for (const [key, serializedEntry] of await AsyncStorage.multiGet(batch)) {
        if (isSerializedEntryExpired(serializedEntry, now)) {
          expiredKeys.push(key);
        }
      }
    }

    if (expiredKeys.length > 0) {
      await AsyncStorage.multiRemove(expiredKeys);
    }
  } catch (error) {
    console.warn('Could not delete expired cached YouTube data', error);
  }
}

function isSerializedEntryExpired(serializedEntry: string | null, now: number): boolean {
  if (!serializedEntry) {
    return false;
  }

  try {
    const entry: unknown = JSON.parse(serializedEntry);
    return isCachedEntry(entry) && isCacheEntryExpired(entry, now);
  } catch {
    return false;
  }
}

/** Deletes all cached YouTube data of one user. Their folders are kept. */
export async function clearCachedYoutubeData(userId: string): Promise<void> {
  const userKeys = findUserCacheKeys(await AsyncStorage.getAllKeys(), userId);
  await AsyncStorage.multiRemove(userKeys);
}

function isCachedEntry(value: unknown): value is CachedEntry<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Record<string, unknown>).storedAt === 'number' &&
    'value' in value
  );
}
