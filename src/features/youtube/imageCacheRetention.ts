import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';

import { isApiDataDueForRefresh } from './apiDataRetention';

/**
 * When the thumbnail and avatar cache was last emptied. Device-wide, like the cache itself:
 * expo-image doesn't store images per account.
 */
export const IMAGE_CACHE_CLEARED_AT_KEY = 'imageCache:clearedAt';

/**
 * Thumbnails and channel avatars are YouTube API data too, and expo-image keeps them on disk.
 * iOS expires them after about a week, but Android's cache only trims by size, so an image could
 * stay for months. Emptying the whole disk cache every 25 days keeps every copy under the 30
 * days YouTube's policies allow (III.E.4); screens simply download what they show again.
 *
 * Run once at startup, signed in or not. A device with no record yet (a new install, or an
 * update from a version without this check) is emptied right away, since its images' age is
 * unknown.
 */
export async function clearImageCacheWhenDue(now: number = Date.now()): Promise<void> {
  try {
    const storedClearedAt = await AsyncStorage.getItem(IMAGE_CACHE_CLEARED_AT_KEY);
    const clearedAt = storedClearedAt === null ? Number.NaN : Number(storedClearedAt);

    if (Number.isFinite(clearedAt) && !isApiDataDueForRefresh(clearedAt, now)) {
      return;
    }

    if (await Image.clearDiskCache()) {
      await AsyncStorage.setItem(IMAGE_CACHE_CLEARED_AT_KEY, String(now));
    }
  } catch (error) {
    console.warn('Could not empty the cached thumbnails', error);
  }
}
