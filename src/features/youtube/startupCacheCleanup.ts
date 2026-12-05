import { clearImageCacheWhenDue } from './imageCacheRetention';
import { deleteExpiredCacheEntries, deleteOutdatedCacheEntries } from './youtubeDataCache';

/**
 * Deletes cached YouTube data that is past its time: entries of older schema versions, entries
 * stored more than 30 days ago (for every account on the device) and, every 25 days, the cached
 * thumbnails. Runs once per app start, before sign-in is restored, so the cleanup also happens
 * while nobody is signed in. Never throws.
 */
export async function runStartupCacheCleanup(): Promise<void> {
  await deleteOutdatedCacheEntries();
  await deleteExpiredCacheEntries();
  await clearImageCacheWhenDue();
}
