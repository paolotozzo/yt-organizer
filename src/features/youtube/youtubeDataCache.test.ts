import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { API_DATA_MAX_AGE_MILLISECONDS } from './apiDataRetention';
import { deleteExpiredCacheEntries, readCachedEntry, writeCachedEntry } from './youtubeDataCache';
import { buildCacheKey } from './youtubeDataCacheKeys';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const USER_ID = '1234567890';
const NOW = 1_900_000_000_000;
const isAnything = (value: unknown): value is unknown => value !== undefined;

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('deleteExpiredCacheEntries', () => {
  it('deletes entries stored more than 30 days ago and keeps everything else', async () => {
    await writeCachedEntry(USER_ID, 'expired', [], NOW - API_DATA_MAX_AGE_MILLISECONDS - 1);
    await writeCachedEntry(USER_ID, 'thirtyDaysOld', [], NOW - API_DATA_MAX_AGE_MILLISECONDS);
    await writeCachedEntry(USER_ID, 'fresh', [], NOW);
    await AsyncStorage.setItem(buildCacheKey(USER_ID, 'broken'), '{not json');
    await AsyncStorage.setItem('folderLibrary:1234567890', '{"storedAt":0}');

    await deleteExpiredCacheEntries(NOW);

    expect([...(await AsyncStorage.getAllKeys())].sort()).toEqual(
      [
        buildCacheKey(USER_ID, 'broken'),
        buildCacheKey(USER_ID, 'fresh'),
        buildCacheKey(USER_ID, 'thirtyDaysOld'),
        'folderLibrary:1234567890',
      ].sort(),
    );
  });
});

describe('readCachedEntry', () => {
  it('ignores an entry past 30 days even before the sweep deletes it', async () => {
    await writeCachedEntry(USER_ID, 'expired', ['old'], Date.now() - API_DATA_MAX_AGE_MILLISECONDS - 1);
    await writeCachedEntry(USER_ID, 'recent', ['new'], Date.now() - 1000);

    expect(await readCachedEntry(USER_ID, 'expired', isAnything)).toBeNull();
    expect((await readCachedEntry(USER_ID, 'recent', isAnything))?.value).toEqual(['new']);
  });
});
