import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { API_DATA_REFRESH_AGE_MILLISECONDS } from './apiDataRetention';
import { clearImageCacheWhenDue, IMAGE_CACHE_CLEARED_AT_KEY } from './imageCacheRetention';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const mockClearDiskCache = jest.fn(async () => true);

jest.mock('expo-image', () => ({
  Image: { clearDiskCache: () => mockClearDiskCache() },
}));

const NOW = 1_900_000_000_000;

beforeEach(async () => {
  await AsyncStorage.clear();
  mockClearDiskCache.mockReset();
  mockClearDiskCache.mockResolvedValue(true);
});

describe('clearImageCacheWhenDue', () => {
  it('empties the cache when it was never emptied, and records when', async () => {
    await clearImageCacheWhenDue(NOW);

    expect(mockClearDiskCache).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem(IMAGE_CACHE_CLEARED_AT_KEY)).toBe(String(NOW));
  });

  it('leaves a recently emptied cache alone', async () => {
    const clearedAt = NOW - API_DATA_REFRESH_AGE_MILLISECONDS + 1;
    await AsyncStorage.setItem(IMAGE_CACHE_CLEARED_AT_KEY, String(clearedAt));

    await clearImageCacheWhenDue(NOW);

    expect(mockClearDiskCache).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(IMAGE_CACHE_CLEARED_AT_KEY)).toBe(String(clearedAt));
  });

  it('empties the cache again after 25 days', async () => {
    await AsyncStorage.setItem(
      IMAGE_CACHE_CLEARED_AT_KEY,
      String(NOW - API_DATA_REFRESH_AGE_MILLISECONDS),
    );

    await clearImageCacheWhenDue(NOW);

    expect(mockClearDiskCache).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem(IMAGE_CACHE_CLEARED_AT_KEY)).toBe(String(NOW));
  });

  it('empties the cache when the record is in the future, since the clock moved', async () => {
    await AsyncStorage.setItem(IMAGE_CACHE_CLEARED_AT_KEY, String(NOW + 1000));

    await clearImageCacheWhenDue(NOW);

    expect(mockClearDiskCache).toHaveBeenCalledTimes(1);
  });

  it('tries again next time when the cache could not be emptied', async () => {
    mockClearDiskCache.mockResolvedValue(false);

    await clearImageCacheWhenDue(NOW);

    expect(await AsyncStorage.getItem(IMAGE_CACHE_CLEARED_AT_KEY)).toBeNull();
  });
});
