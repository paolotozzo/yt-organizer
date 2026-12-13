import { systemTiming, type Timing } from '@/utils/timing';

import { deleteCachedEntries, readCachedEntry, writeCachedEntry } from './youtubeDataCache';
import { buildCacheKey, type CachedEntry } from './youtubeDataCacheKeys';
import {
  LOADING_RESOURCE_SNAPSHOT,
  YoutubeResource,
  type YoutubeResourceDefinition,
  type YoutubeResourceSnapshot,
} from './youtubeResource';

/** Where fetched data is kept on the device, for one account. */
export type YoutubeResourceStorage = {
  read: <Value>(
    entryName: string,
    isValidValue: (value: unknown) => value is Value,
  ) => Promise<CachedEntry<Value> | null>;
  write: (entryName: string, entry: CachedEntry<unknown>) => Promise<void>;
  remove: (entryName: string) => Promise<void>;
};

/**
 * The account's YouTube data in use by the screens, one copy per cache entry, so no two screens
 * show different versions or ask for the same data twice (see YoutubeResource). Data no screen
 * shows any more is dropped from memory; its cached copy stays on the device.
 */
export class YoutubeResourceStore {
  private readonly resources = new Map<string, YoutubeResource<unknown>>();
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly storage: YoutubeResourceStorage,
    private readonly timing: Timing = systemTiming,
  ) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot<Value>(entryName: string): YoutubeResourceSnapshot<Value> {
    return this.find<Value>(entryName)?.getSnapshot() ?? LOADING_RESOURCE_SNAPSHOT;
  }

  /** Loads the data and keeps it up to date until the returned function is called. */
  watch<Value>(definition: YoutubeResourceDefinition<Value>): () => void {
    return this.findOrCreate(definition).watch();
  }

  /** Asks YouTube whatever the age of the data. A failure ends up in its `problem`. */
  refresh<Value>(definition: YoutubeResourceDefinition<Value>): Promise<void> {
    return this.findOrCreate(definition).refresh();
  }

  /** Changes loaded data in memory only, e.g. to append another page. */
  updateLoadedValue<Value>(
    entryName: string,
    update: (currentValue: Value) => Value,
    options?: { shouldCache?: boolean },
  ): Promise<void> {
    return this.find<Value>(entryName)?.updateLoadedValue(update, options) ?? Promise.resolve();
  }

  /**
   * Has the data fetched again the next time a screen needs it, whatever its age, after the app
   * changed it on YouTube.
   */
  async invalidate(entryName: string): Promise<void> {
    this.resources.get(entryName)?.markOutdated();
    await this.storage.remove(entryName);
  }

  recheckIfStale(entryName: string): void {
    this.resources.get(entryName)?.recheckIfStale();
  }

  /** Looks for newer data wherever the screens show some past its maximum age. */
  recheckWatched(): void {
    this.listWatched().forEach((resource) => resource.recheckIfStale());
  }

  /** Tries the failed loads again now, e.g. once the device is back online. */
  retryFailed(): void {
    this.listWatched().forEach((resource) => resource.retryIfFailed());
  }

  /** Loads everything the screens show from YouTube again, after the cache was cleared. */
  async reload(): Promise<void> {
    await Promise.all(this.listWatched().map((resource) => resource.refresh()));
  }

  /** Stops its requests and retries for good, when the account's screens go away. */
  dispose(): void {
    this.resources.forEach((resource) => resource.dispose());
    this.listeners.clear();
  }

  private listWatched(): YoutubeResource<unknown>[] {
    return [...this.resources.values()].filter((resource) => resource.isWatched());
  }

  /** The entry name decides the type of its data, as it does in the cache. */
  private find<Value>(entryName: string): YoutubeResource<Value> | undefined {
    return this.resources.get(entryName) as YoutubeResource<Value> | undefined;
  }

  private findOrCreate<Value>(definition: YoutubeResourceDefinition<Value>): YoutubeResource<Value> {
    const { entryName, isValidValue } = definition;
    const existingResource = this.find<Value>(entryName);

    if (existingResource) {
      return existingResource;
    }

    const resource = new YoutubeResource<Value>({
      definition,
      cache: {
        read: () => this.storage.read(entryName, isValidValue),
        write: (entry) => this.storage.write(entryName, entry),
      },
      timing: this.timing,
      onChange: () => this.listeners.forEach((listener) => listener()),
      onIdle: () => this.resources.delete(entryName),
    });
    this.resources.set(entryName, resource as unknown as YoutubeResource<unknown>);
    return resource;
  }
}

/** The on-device cache of one account, see youtubeDataCache. */
export function createYoutubeResourceStorage(userId: string): YoutubeResourceStorage {
  return {
    read: (entryName, isValidValue) => readCachedEntry(userId, entryName, isValidValue),
    write: (entryName, entry) => writeCachedEntry(userId, entryName, entry.value, entry.storedAt),
    remove: async (entryName) => {
      try {
        await deleteCachedEntries([buildCacheKey(userId, entryName)]);
      } catch (error) {
        console.warn(`Could not delete cached YouTube data "${entryName}"`, error);
      }
    },
  };
}
