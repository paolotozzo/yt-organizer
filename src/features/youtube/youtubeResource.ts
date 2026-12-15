import type { Timing } from '@/utils/timing';

import {
  BLOCKED_RESOURCE_RECHECK_INTERVAL_MILLISECONDS,
  FAILED_RESOURCE_RETRY_DELAYS_MILLISECONDS,
  RECHECK_MINIMUM_INTERVAL_MILLISECONDS,
} from './freshnessPolicy';
import { isCacheEntryFresh, type CachedEntry } from './youtubeDataCacheKeys';
import { isBlockingProblem, YoutubeApiError } from './youtubeApiClient';

export type YoutubeResourceState<Value> =
  | { status: 'loading' }
  | { status: 'failed'; errorMessage: string }
  | { status: 'loaded'; value: Value };

/** Why the last check or refresh failed. An older value, if any, is still shown. */
export type YoutubeResourceProblem = {
  errorMessage: string;
  /** When the value still shown was up to date; null when there is none. */
  shownValueUpdatedAt: number | null;
};

export type YoutubeResourceSnapshot<Value> = {
  state: YoutubeResourceState<Value>;
  /** True during a refresh the person asked for. */
  isRefreshing: boolean;
  /**
   * True while a value past its maximum age is checked or loaded again on its own, e.g. when a
   * screen opens, so a screen can say newer data may be coming.
   */
  isChecking: boolean;
  problem: YoutubeResourceProblem | null;
};

export type CachedValueVerdict = 'current' | 'outdated' | 'unknown';

/** What one kind of YouTube data is, and how it is loaded, checked and cached. */
export type YoutubeResourceDefinition<Value> = {
  /** Names the cache entry. Everything asking for the same name shares one copy. */
  entryName: string;
  maxAgeMilliseconds: number;
  isValidValue: (value: unknown) => value is Value;
  fetchFreshValue: () => Promise<Value>;
  /** Shown when loading fails with an error that isn't a YoutubeApiError. */
  fallbackErrorMessage: string;
  /** A free check, e.g. against a public feed, of whether a value past its age is outdated. */
  freeCheck?: {
    check: (value: Value) => Promise<CachedValueVerdict>;
    /** A value the check can't judge is used until this age, rather than spend quota. */
    unverifiedMaxAgeMilliseconds: number;
    /** Shown while the check can't tell. */
    problemMessage: string;
  };
  /**
   * Makes a fetched value smaller before it is cached, e.g. by shortening descriptions; the
   * screens still get the full value. Must keep the value valid.
   */
  prepareForCache?: (freshValue: Value) => Value;
  /**
   * Combines the value on screen with a newer one that arrives on its own, e.g. to keep the
   * further pages already loaded. Defaults to the newer value.
   */
  mergeNewerValue?: (shownValue: Value, newerValue: Value) => Value;
  /**
   * The value to cache when a fresh one arrives, given the entry cached before, e.g. to keep
   * the further pages saved earlier, so they still show when YouTube can't be asked. Defaults
   * to the fresh value.
   */
  combineWithCachedEntry?: (
    cachedEntry: CachedEntry<Value>,
    freshValue: Value,
    now: number,
  ) => Value;
  /** Whether a value may be cached, e.g. not too big. One that may not keeps the older copy. */
  fitsInCache?: (value: Value) => boolean;
};

export type YoutubeResourceCache<Value> = {
  read: () => Promise<CachedEntry<Value> | null>;
  write: (entry: CachedEntry<Value>) => Promise<void>;
};

type YoutubeResourceOptions<Value> = {
  definition: YoutubeResourceDefinition<Value>;
  cache: YoutubeResourceCache<Value>;
  timing: Timing;
  onChange: () => void;
  /** Nothing watches it and nothing is loading any more. */
  onIdle: () => void;
};

export const LOADING_RESOURCE_SNAPSHOT: YoutubeResourceSnapshot<never> = {
  state: { status: 'loading' },
  isRefreshing: false,
  isChecking: false,
  problem: null,
};

/**
 * One piece of YouTube data, shared by every screen that shows it. The cached value shows at
 * once, and YouTube is only asked when there is none or it is past its maximum age. A failed
 * load keeps the value already shown, says so in `problem`, and is tried again later for as long
 * as a screen watches.
 */
export class YoutubeResource<Value> {
  private snapshot: YoutubeResourceSnapshot<Value> = LOADING_RESOURCE_SNAPSHOT;
  private watcherCount = 0;
  /** When the value shown was fetched or last found to be current; null while there is none. */
  private shownValueUpdatedAt: number | null = null;
  /** The value shown is known to be wrong, however recent it is. */
  private isOutdated = false;
  private hasReadCache = false;
  private runningCheck: Promise<void> | null = null;
  private runningFetch: Promise<void> | null = null;
  private lastCheckedAt = 0;
  /** The last problem was one that trying again soon can't solve. */
  private isBlocked = false;
  private retryCount = 0;
  private cancelScheduledRetry: (() => void) | null = null;
  private isDisposed = false;

  constructor(private readonly options: YoutubeResourceOptions<Value>) {}

  getSnapshot(): YoutubeResourceSnapshot<Value> {
    return this.snapshot;
  }

  isWatched(): boolean {
    return this.watcherCount > 0;
  }

  /** Loads the value and keeps retrying failures until the returned function is called. */
  watch(): () => void {
    this.watcherCount += 1;
    this.recheckIfStale();

    return () => {
      this.watcherCount -= 1;

      if (!this.isWatched()) {
        this.cancelRetry();
        this.reportIfIdle();
      }
    };
  }

  /** Loads a newer value when the one shown is past its maximum age. Free while it is recent. */
  recheckIfStale(): void {
    const minimumInterval = this.isBlocked
      ? BLOCKED_RESOURCE_RECHECK_INTERVAL_MILLISECONDS
      : RECHECK_MINIMUM_INTERVAL_MILLISECONDS;
    const wasCheckedJustNow = this.now() - this.lastCheckedAt < minimumInterval;

    if (!this.hasReadCache || (!this.isUpToDate() && !wasCheckedJustNow)) {
      this.check();
    }
  }

  /** Tries again now if the last load failed, e.g. once the device is back online. */
  retryIfFailed(): void {
    if (this.snapshot.problem && !this.isBlocked) {
      this.check();
    }
  }

  /** Asks YouTube whatever the age of the value. A failure ends up in `problem`. */
  async refresh(): Promise<void> {
    this.cancelRetry();
    this.retryCount = 0;
    const { state } = this.snapshot;
    this.publish({
      isRefreshing: true,
      state: state.status === 'failed' ? { status: 'loading' } : state,
    });

    await this.fetch();
    this.publish({ isRefreshing: false });
  }

  /**
   * Changes the loaded value, e.g. to append another page. With `shouldCache`, the cached copy
   * becomes the changed value too, keeping the age of the value it changed.
   */
  async updateLoadedValue(
    update: (currentValue: Value) => Value,
    { shouldCache = false }: { shouldCache?: boolean } = {},
  ): Promise<void> {
    const { state } = this.snapshot;

    if (state.status !== 'loaded') {
      return;
    }

    const value = update(state.value);
    this.publish({ state: { status: 'loaded', value } });

    if (shouldCache && this.shownValueUpdatedAt !== null) {
      await this.writeToCacheIfItFits({ storedAt: this.shownValueUpdatedAt, value });
    }
  }

  /** The next check fetches a new value, even if the one shown is recent or was just checked. */
  markOutdated(): void {
    this.isOutdated = true;
    this.lastCheckedAt = 0;
  }

  /** Stops its requests and retries for good. */
  dispose(): void {
    this.isDisposed = true;
    this.cancelRetry();
  }

  private check(): Promise<void> {
    if (this.isDisposed) {
      return Promise.resolve();
    }

    this.runningCheck ??= this.loadCachedThenFresh().finally(() => {
      this.runningCheck = null;
      this.lastCheckedAt = this.now();
      this.reportIfIdle();
    });
    return this.runningCheck;
  }

  private async loadCachedThenFresh(): Promise<void> {
    await this.readCacheOnce();

    if (this.isUpToDate()) {
      return;
    }

    this.publish({ isChecking: true });

    try {
      if (!(await this.isShownValueGoodEnough())) {
        await this.fetch();
      }
    } finally {
      this.publish({ isChecking: false });
    }
  }

  private async readCacheOnce(): Promise<void> {
    if (this.hasReadCache) {
      return;
    }

    const cachedEntry = await this.options.cache.read();
    this.hasReadCache = true;

    if (cachedEntry && cachedEntry.storedAt > (this.shownValueUpdatedAt ?? 0)) {
      this.showNewerValue(cachedEntry);
    }
  }

  /** Asks the free check, if there is one, whether the API can be left alone. */
  private async isShownValueGoodEnough(): Promise<boolean> {
    const { freeCheck } = this.options.definition;
    const { state } = this.snapshot;

    if (!freeCheck || state.status !== 'loaded' || this.shownValueUpdatedAt === null) {
      return false;
    }

    const verdict = await freeCheck.check(state.value);

    // A refresh may have finished meanwhile.
    if (this.isUpToDate()) {
      return true;
    }

    if (verdict === 'current') {
      await this.confirmCachedValue();
      return true;
    }

    const age = this.now() - this.shownValueUpdatedAt;

    if (verdict === 'unknown' && age <= freeCheck.unverifiedMaxAgeMilliseconds) {
      this.reportProblem(freeCheck.problemMessage, { isBlocked: false });
      return true;
    }

    return false;
  }

  /** The cached value, not the one shown, which may hold further pages that aren't cached. */
  private async confirmCachedValue(): Promise<void> {
    const cachedEntry = await this.options.cache.read();
    const updatedAt = this.now();

    if (cachedEntry) {
      await this.options.cache.write({ storedAt: updatedAt, value: cachedEntry.value });
    }

    this.shownValueUpdatedAt = updatedAt;
    this.resetRetries();
    this.publish({ problem: null });
  }

  private fetch(): Promise<void> {
    if (this.isDisposed) {
      return Promise.resolve();
    }

    this.runningFetch ??= this.fetchAndCache().finally(() => {
      this.runningFetch = null;
      this.lastCheckedAt = this.now();
      this.reportIfIdle();
    });
    return this.runningFetch;
  }

  private async fetchAndCache(): Promise<void> {
    const {
      entryName,
      fetchFreshValue,
      prepareForCache = keepValueAsIs,
      fallbackErrorMessage,
    } = this.options.definition;

    try {
      const value = await fetchFreshValue();
      const storedAt = this.now();
      // Cached before it shows: whoever sees the value may rely on the cached copy.
      await this.options.cache.write({
        storedAt,
        value: prepareForCache(await this.combineWithCachedEntry(value, storedAt)),
      });
      this.resetRetries();
      this.showNewerValue({ storedAt, value });
    } catch (error) {
      console.warn(`Could not load YouTube data "${entryName}"`, error);
      this.reportProblem(error instanceof YoutubeApiError ? error.message : fallbackErrorMessage, {
        isBlocked: isBlockingProblem(error),
      });
    }
  }

  /** The fresh value with what is worth keeping from the cached one, if it fits in the cache. */
  private async combineWithCachedEntry(freshValue: Value, now: number): Promise<Value> {
    const { combineWithCachedEntry, fitsInCache = fitsAnywhere } = this.options.definition;

    if (!combineWithCachedEntry) {
      return freshValue;
    }

    try {
      const cachedEntry = await this.options.cache.read();
      const combinedValue = cachedEntry
        ? combineWithCachedEntry(cachedEntry, freshValue, now)
        : freshValue;
      return fitsInCache(combinedValue) ? combinedValue : freshValue;
    } catch (error) {
      console.warn(`Could not read the cached "${this.options.definition.entryName}"`, error);
      return freshValue;
    }
  }

  private async writeToCacheIfItFits({ storedAt, value }: CachedEntry<Value>): Promise<void> {
    const { prepareForCache = keepValueAsIs, fitsInCache = fitsAnywhere } = this.options.definition;

    if (!fitsInCache(value)) {
      return;
    }

    try {
      await this.options.cache.write({ storedAt, value: prepareForCache(value) });
    } catch (error) {
      console.warn(`Could not cache "${this.options.definition.entryName}"`, error);
    }
  }

  private showNewerValue({ storedAt, value }: CachedEntry<Value>): void {
    const { mergeNewerValue = takeNewerValue } = this.options.definition;
    const { state, isRefreshing } = this.snapshot;
    // A refresh the person asked for starts the list over; any other keeps their place in it.
    const isMerged = state.status === 'loaded' && !isRefreshing;
    this.shownValueUpdatedAt = storedAt;
    this.isOutdated = false;
    this.publish({
      state: { status: 'loaded', value: isMerged ? mergeNewerValue(state.value, value) : value },
      problem: null,
    });
  }

  private resetRetries(): void {
    this.cancelRetry();
    this.retryCount = 0;
    this.isBlocked = false;
  }

  private reportProblem(errorMessage: string, { isBlocked }: { isBlocked: boolean }): void {
    const { state } = this.snapshot;
    this.isBlocked = isBlocked;
    this.publish({
      state: state.status === 'loaded' ? state : { status: 'failed', errorMessage },
      problem: { errorMessage, shownValueUpdatedAt: this.shownValueUpdatedAt },
    });
    this.scheduleRetry();
  }

  private scheduleRetry(): void {
    this.cancelRetry();

    if (this.isBlocked || this.isDisposed || !this.isWatched()) {
      return;
    }

    const delayIndex = Math.min(
      this.retryCount,
      FAILED_RESOURCE_RETRY_DELAYS_MILLISECONDS.length - 1,
    );
    this.retryCount += 1;
    this.cancelScheduledRetry = this.options.timing.schedule(
      () => this.check(),
      FAILED_RESOURCE_RETRY_DELAYS_MILLISECONDS[delayIndex],
    );
  }

  private cancelRetry(): void {
    this.cancelScheduledRetry?.();
    this.cancelScheduledRetry = null;
  }

  /** Recent, with no refresh failed since: one that did still has to be made up for. */
  private isUpToDate(): boolean {
    return (
      !this.isOutdated &&
      this.snapshot.problem === null &&
      this.shownValueUpdatedAt !== null &&
      isCacheEntryFresh(
        { storedAt: this.shownValueUpdatedAt, value: null },
        this.now(),
        this.options.definition.maxAgeMilliseconds,
      )
    );
  }

  private reportIfIdle(): void {
    if (!this.isWatched() && !this.runningCheck && !this.runningFetch) {
      this.options.onIdle();
    }
  }

  private now(): number {
    return this.options.timing.now();
  }

  private publish(changes: Partial<YoutubeResourceSnapshot<Value>>): void {
    this.snapshot = { ...this.snapshot, ...changes };

    if (!this.isDisposed) {
      this.options.onChange();
    }
  }
}

function fitsAnywhere(): boolean {
  return true;
}

function keepValueAsIs<Value>(value: Value): Value {
  return value;
}

function takeNewerValue<Value>(_shownValue: Value, newerValue: Value): Value {
  return newerValue;
}
