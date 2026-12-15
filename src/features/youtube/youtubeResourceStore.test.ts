import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { FAILED_RESOURCE_RETRY_DELAYS_MILLISECONDS } from './freshnessPolicy';
import { YoutubeApiError } from './youtubeApiClient';
import type { CachedEntry } from './youtubeDataCacheKeys';
import type { CachedValueVerdict, YoutubeResourceDefinition } from './youtubeResource';
import { YoutubeResourceStore } from './youtubeResourceStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('./quotaBudgetTracker', () => ({ trySpendQuotaUnits: () => true }));

const HOUR = 60 * 60_000;
const MAX_AGE = HOUR;
const ENTRY_NAME = 'things';

function buildStore(cachedEntry: CachedEntry<string> | null = null) {
  let storedEntry: CachedEntry<unknown> | null = cachedEntry;
  const store = new YoutubeResourceStore({
    read: async <Value>() => storedEntry as CachedEntry<Value> | null,
    write: async (_entryName, entry) => {
      storedEntry = entry;
    },
    remove: async () => {
      storedEntry = null;
    },
  });
  const fetchFreshValue = jest.fn(async () => 'fresh');
  const definition: YoutubeResourceDefinition<string> = {
    entryName: ENTRY_NAME,
    maxAgeMilliseconds: MAX_AGE,
    isValidValue: (value): value is string => typeof value === 'string',
    fetchFreshValue,
    fallbackErrorMessage: 'Could not load the things.',
  };

  return {
    store,
    definition,
    fetchFreshValue,
    getStoredEntry: () => storedEntry,
    getSnapshot: () => store.getSnapshot<string>(ENTRY_NAME),
  };
}

async function settle() {
  await jest.advanceTimersByTimeAsync(0);
}

describe('YoutubeResourceStore', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('uses recent cached data without asking YouTube, until it is past its age', async () => {
    const { store, definition, fetchFreshValue, getSnapshot } = buildStore({
      storedAt: Date.now(),
      value: 'cached',
    });
    store.watch(definition);
    await settle();
    expect(getSnapshot().state).toEqual({ status: 'loaded', value: 'cached' });
    expect(fetchFreshValue).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(MAX_AGE + 1);
    store.recheckWatched();
    await settle();
    expect(getSnapshot().state).toEqual({ status: 'loaded', value: 'fresh' });
  });

  it('asks YouTube again for recent data once it is invalidated', async () => {
    const { store, definition, fetchFreshValue, getSnapshot } = buildStore({
      storedAt: Date.now(),
      value: 'cached',
    });
    store.watch(definition);
    await settle();

    await store.invalidate(ENTRY_NAME);
    expect(fetchFreshValue).not.toHaveBeenCalled();

    store.recheckIfStale(ENTRY_NAME);
    await settle();
    store.recheckIfStale(ENTRY_NAME);
    await settle();
    expect(getSnapshot().state).toEqual({ status: 'loaded', value: 'fresh' });
    expect(fetchFreshValue).toHaveBeenCalledTimes(1);
  });

  it('shares one request between two screens', async () => {
    const { store, definition, fetchFreshValue } = buildStore();
    store.watch(definition);
    store.watch(definition);
    store.refresh(definition);
    await settle();

    expect(fetchFreshValue).toHaveBeenCalledTimes(1);
  });

  it('says it is checking while data past its age loads again on its own', async () => {
    const { store, definition, fetchFreshValue, getSnapshot } = buildStore({
      storedAt: Date.now() - 2 * HOUR,
      value: 'cached',
    });
    let finishFetch = () => {};
    fetchFreshValue.mockImplementationOnce(
      () => new Promise((resolve) => (finishFetch = () => resolve('fresh'))),
    );
    store.watch(definition);
    await settle();
    expect(getSnapshot()).toMatchObject({
      state: { status: 'loaded', value: 'cached' },
      isChecking: true,
    });

    finishFetch();
    await settle();
    expect(getSnapshot()).toMatchObject({
      state: { status: 'loaded', value: 'fresh' },
      isChecking: false,
    });
  });

  it('keeps older data when loading fails, says so, and tries again later', async () => {
    const storedAt = Date.now() - 2 * HOUR;
    const { store, definition, fetchFreshValue, getSnapshot } = buildStore({
      storedAt,
      value: 'cached',
    });
    fetchFreshValue.mockRejectedValueOnce(new Error('offline'));
    store.watch(definition);
    await settle();
    expect(getSnapshot()).toEqual({
      state: { status: 'loaded', value: 'cached' },
      isRefreshing: false,
      isChecking: false,
      problem: { errorMessage: 'Could not load the things.', shownValueUpdatedAt: storedAt },
    });

    await jest.advanceTimersByTimeAsync(FAILED_RESOURCE_RETRY_DELAYS_MILLISECONDS[0]);
    expect(getSnapshot()).toEqual({
      state: { status: 'loaded', value: 'fresh' },
      isRefreshing: false,
      isChecking: false,
      problem: null,
    });
  });

  it('makes up for a failed refresh of recent data', async () => {
    const { store, definition, fetchFreshValue, getSnapshot } = buildStore({
      storedAt: Date.now(),
      value: 'cached',
    });
    store.watch(definition);
    await settle();
    fetchFreshValue.mockRejectedValueOnce(new Error('offline'));
    await store.refresh(definition);
    expect(getSnapshot().problem).not.toBeNull();

    store.retryFailed();
    await settle();
    expect(getSnapshot().state).toEqual({ status: 'loaded', value: 'fresh' });
  });

  it('does not keep asking once the quota is used up', async () => {
    const { store, definition, fetchFreshValue, getSnapshot } = buildStore();
    fetchFreshValue.mockRejectedValue(
      new YoutubeApiError('Quota used up', { httpStatus: 403, reason: 'quotaExceeded' }),
    );
    store.watch(definition);
    await jest.advanceTimersByTimeAsync(12 * HOUR);

    expect(fetchFreshValue).toHaveBeenCalledTimes(1);
    expect(getSnapshot().state).toEqual({ status: 'failed', errorMessage: 'Quota used up' });
  });

  it('stops retrying once no screen shows the data', async () => {
    const { store, definition, fetchFreshValue } = buildStore();
    fetchFreshValue.mockRejectedValue(new Error('offline'));
    const stopWatching = store.watch(definition);
    await settle();
    stopWatching();
    await jest.advanceTimersByTimeAsync(12 * HOUR);

    expect(fetchFreshValue).toHaveBeenCalledTimes(1);
  });

  describe('with a free check', () => {
    async function openWithVerdict(verdict: CachedValueVerdict, ageMilliseconds: number) {
      const built = buildStore({ storedAt: Date.now() - ageMilliseconds, value: 'cached' });
      built.store.watch({
        ...built.definition,
        freeCheck: {
          check: async () => verdict,
          unverifiedMaxAgeMilliseconds: 24 * HOUR,
          problemMessage: "Couldn't check.",
        },
      });
      await settle();
      return built;
    }

    it('counts data found current as new, without spending quota', async () => {
      const { fetchFreshValue, getStoredEntry, getSnapshot } = await openWithVerdict(
        'current',
        2 * HOUR,
      );
      expect(fetchFreshValue).not.toHaveBeenCalled();
      expect(getStoredEntry()).toEqual({ storedAt: Date.now(), value: 'cached' });
      expect(getSnapshot().problem).toBeNull();
    });

    it('asks YouTube when there is something newer', async () => {
      const { fetchFreshValue } = await openWithVerdict('outdated', 2 * HOUR);
      expect(fetchFreshValue).toHaveBeenCalledTimes(1);
    });

    it('spends no quota while the check fails, until the data is a day old', async () => {
      const recent = await openWithVerdict('unknown', 23 * HOUR);
      expect(recent.fetchFreshValue).not.toHaveBeenCalled();
      expect(recent.getSnapshot().problem?.errorMessage).toBe("Couldn't check.");

      const old = await openWithVerdict('unknown', 25 * HOUR);
      expect(old.fetchFreshValue).toHaveBeenCalledTimes(1);
    });
  });

  describe('keeping more than the fresh value in the cache', () => {
    it('caches a changed value when asked, keeping its age', async () => {
      const storedAt = Date.now();
      const { store, definition, getStoredEntry } = buildStore({ storedAt, value: 'cached' });
      store.watch(definition);
      await settle();

      await store.updateLoadedValue<string>(ENTRY_NAME, (value) => `${value}+more`);
      expect(getStoredEntry()).toEqual({ storedAt, value: 'cached' });

      await store.updateLoadedValue<string>(ENTRY_NAME, (value) => `${value}+saved`, {
        shouldCache: true,
      });
      expect(getStoredEntry()).toEqual({ storedAt, value: 'cached+more+saved' });
    });

    it('combines a fresh value with the cached entry, unless the result is too big', async () => {
      const built = buildStore({ storedAt: Date.now() - 2 * HOUR, value: 'cached' });
      const definition: YoutubeResourceDefinition<string> = {
        ...built.definition,
        combineWithCachedEntry: (cachedEntry, freshValue) => `${freshValue}+${cachedEntry.value}`,
        fitsInCache: (value) => value.length <= 20,
      };
      built.store.watch(definition);
      await settle();
      expect(built.getStoredEntry()?.value).toBe('fresh+cached');

      await built.store.refresh(definition);
      // "fresh+fresh+cached" fits; one more round would not.
      expect(built.getStoredEntry()?.value).toBe('fresh+fresh+cached');
      await built.store.refresh(definition);
      expect(built.getStoredEntry()?.value).toBe('fresh');
    });
  });
});
