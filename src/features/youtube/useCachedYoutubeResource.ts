import { useCallback, useEffect, useRef, useState } from 'react';

import { useOnScreenReturn } from '@/utils/useOnScreenReturn';

import { YoutubeApiError } from './youtubeApiClient';
import { readCachedEntry, writeCachedEntry } from './youtubeDataCache';
import { isCacheEntryFresh } from './youtubeDataCacheKeys';

export type CachedResourceState<Value> =
  | { status: 'loading' }
  | { status: 'failed'; errorMessage: string }
  | { status: 'loaded'; value: Value };

type CachedResourceOptions<Value> = {
  userId: string;
  entryName: string;
  maxAgeMilliseconds: number;
  isValidValue: (value: unknown) => value is Value;
  /** Must be stable (wrapped in useCallback); a new function reloads the resource. */
  fetchFreshValue: () => Promise<Value>;
  /** Shown when the first load fails with an error that isn't a YoutubeApiError. */
  fallbackErrorMessage: string;
  /**
   * Optional free check, e.g. against a public feed, that an expired cached value is still
   * up to date. When it says yes, the value is kept for another full maximum age and YouTube's
   * API is not called. Must be stable (wrapped in useCallback) and resolve false on failure.
   */
  isCachedValueStillCurrent?: (cachedValue: Value) => Promise<boolean>;
  /**
   * Makes a fetched value smaller before it is cached, e.g. by shortening descriptions; the
   * screen still gets the full value. Must be stable and keep the value valid.
   */
  prepareForCache?: (freshValue: Value) => Value;
  /**
   * Combines the value on screen with a newer one found on coming back to the screen, e.g. to
   * keep the further pages already loaded. Defaults to the newer value. Must be stable.
   */
  mergeNewerValue?: (shownValue: Value, newerValue: Value) => Value;
};

type CachedResource<Value> = {
  state: CachedResourceState<Value>;
  isRefreshing: boolean;
  /** Fetches from YouTube, ignoring the cache. */
  refresh: () => Promise<void>;
  /** Changes the loaded value in memory only, e.g. to append another page. */
  updateLoadedValue: (update: (currentValue: Value) => Value) => void;
  /** Loads a newer value when the one shown is past its maximum age. Free while it is recent. */
  recheckIfStale: () => void;
};

/** After a failed or finished check, coming back to the screen checks again only past this. */
const MINIMUM_RECHECK_INTERVAL_MILLISECONDS = 60_000;

/**
 * Stale-while-revalidate loading of YouTube data: the cached value is shown at once, and
 * YouTube is only asked when there is no cached value or it is older than the maximum age, both
 * when the screen opens and each time the person comes back to it (see useOnScreenReturn).
 * A failed reload keeps the value already on screen.
 */
export function useCachedYoutubeResource<Value>({
  userId,
  entryName,
  maxAgeMilliseconds,
  isValidValue,
  fetchFreshValue,
  fallbackErrorMessage,
  isCachedValueStillCurrent,
  prepareForCache = keepValueAsIs,
  mergeNewerValue = takeNewerValue,
}: CachedResourceOptions<Value>): CachedResource<Value> {
  const [state, setState] = useState<CachedResourceState<Value>>({ status: 'loading' });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isMountedRef = useRef(true);
  /** When the value shown was fetched or last found to be current; 0 while there is none. */
  const shownValueStoredAtRef = useRef(0);
  const lastCheckAtRef = useRef(0);
  const isCheckingRef = useRef(false);

  const showNewerValue = useCallback(
    (newerValue: Value, storedAt: number) => {
      shownValueStoredAtRef.current = storedAt;
      setState((currentState) => ({
        status: 'loaded',
        value:
          currentState.status === 'loaded'
            ? mergeNewerValue(currentState.value, newerValue)
            : newerValue,
      }));
    },
    [mergeNewerValue],
  );

  const fetchAndCache = useCallback(
    async ({ replacesShownValue }: { replacesShownValue: boolean }) => {
      try {
        const freshValue = await fetchFreshValue();
        await writeCachedEntry(userId, entryName, prepareForCache(freshValue));

        if (isMountedRef.current && replacesShownValue) {
          shownValueStoredAtRef.current = Date.now();
          setState({ status: 'loaded', value: freshValue });
        } else if (isMountedRef.current) {
          showNewerValue(freshValue, Date.now());
        }
      } catch (error) {
        if (isMountedRef.current) {
          setState((currentState) =>
            currentState.status === 'loaded'
              ? currentState
              : { status: 'failed', errorMessage: describeError(error, fallbackErrorMessage) },
          );
        }

        console.warn(`Could not load YouTube data "${entryName}"`, error);
      }
    },
    [entryName, fallbackErrorMessage, fetchFreshValue, prepareForCache, showNewerValue, userId],
  );

  const loadCachedThenFresh = useCallback(
    async () => {
      const cachedEntry = await readCachedEntry(userId, entryName, isValidValue);

      // On a recheck the entry is usually the one shown, unless another screen updated it.
      if (
        cachedEntry &&
        isMountedRef.current &&
        cachedEntry.storedAt > shownValueStoredAtRef.current
      ) {
        showNewerValue(cachedEntry.value, cachedEntry.storedAt);
      }

      const isCacheFresh =
        cachedEntry !== null && isCacheEntryFresh(cachedEntry, Date.now(), maxAgeMilliseconds);

      if (isCacheFresh) {
        return;
      }

      if (cachedEntry && (await isCachedValueStillCurrent?.(cachedEntry.value))) {
        await writeCachedEntry(userId, entryName, cachedEntry.value);
        shownValueStoredAtRef.current = Date.now();
        return;
      }

      await fetchAndCache({ replacesShownValue: false });
    },
    // isValidValue is a plain type guard and maxAge a constant; neither should reload data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entryName, fetchAndCache, isCachedValueStillCurrent, showNewerValue, userId],
  );

  const check = useCallback(async () => {
    isCheckingRef.current = true;

    try {
      await loadCachedThenFresh();
    } finally {
      isCheckingRef.current = false;
      lastCheckAtRef.current = Date.now();
    }
  }, [loadCachedThenFresh]);

  useEffect(() => {
    isMountedRef.current = true;
    shownValueStoredAtRef.current = 0;
    setState({ status: 'loading' });
    check();

    return () => {
      isMountedRef.current = false;
    };
  }, [check]);

  const recheckIfStale = useCallback(() => {
    const now = Date.now();
    const hasCheckedJustNow = now - lastCheckAtRef.current < MINIMUM_RECHECK_INTERVAL_MILLISECONDS;
    const isShownValueRecent = now - shownValueStoredAtRef.current <= maxAgeMilliseconds;

    if (!isCheckingRef.current && !hasCheckedJustNow && !isShownValueRecent) {
      check();
    }
  }, [check, maxAgeMilliseconds]);

  useOnScreenReturn(recheckIfStale);

  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    setState((currentState) =>
      currentState.status === 'failed' ? { status: 'loading' } : currentState,
    );

    try {
      await fetchAndCache({ replacesShownValue: true });
    } finally {
      if (isMountedRef.current) {
        setIsRefreshing(false);
      }
    }
  }, [fetchAndCache]);

  const updateLoadedValue = useCallback((update: (currentValue: Value) => Value) => {
    setState((currentState) =>
      currentState.status === 'loaded'
        ? { status: 'loaded', value: update(currentState.value) }
        : currentState,
    );
  }, []);

  return { state, isRefreshing, refresh, updateLoadedValue, recheckIfStale };
}

function keepValueAsIs<Value>(value: Value): Value {
  return value;
}

function takeNewerValue<Value>(_shownValue: Value, newerValue: Value): Value {
  return newerValue;
}

function describeError(error: unknown, fallbackErrorMessage: string): string {
  return error instanceof YoutubeApiError ? error.message : fallbackErrorMessage;
}
