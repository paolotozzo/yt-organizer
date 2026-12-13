import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';

import { useOnScreenReturn } from '@/utils/useOnScreenReturn';

import {
  LOADING_RESOURCE_SNAPSHOT,
  type YoutubeResourceDefinition,
  type YoutubeResourceSnapshot,
} from './youtubeResource';
import { useYoutubeResourceStore } from './YoutubeResourcesProvider';

export type UsedYoutubeResource<Value> = YoutubeResourceSnapshot<Value> & {
  /** Fetches from YouTube, ignoring the cache. A failure ends up in `problem`. */
  refresh: () => Promise<void>;
  /**
   * Changes the loaded value, e.g. to append another page; in memory only unless `shouldCache`.
   */
  updateLoadedValue: (
    update: (currentValue: Value) => Value,
    options?: { shouldCache?: boolean },
  ) => Promise<void>;
};

type UseYoutubeResourceOptions = {
  /** False to load nothing yet; the resource then shows as loading. */
  isEnabled?: boolean;
};

/**
 * YouTube API data shared by every screen that asks for the same entry: cached data shows at
 * once, and is checked when the screen opens, each time the person comes back to it, and on the
 * app-wide refresh triggers (see YoutubeResourceStore).
 */
export function useYoutubeResource<Value>(
  definition: YoutubeResourceDefinition<Value>,
  { isEnabled = true }: UseYoutubeResourceOptions = {},
): UsedYoutubeResource<Value> {
  const store = useYoutubeResourceStore();
  const { entryName } = definition;
  // The entry name says what is loaded, so the definition only changes with it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const entryDefinition = useMemo(() => definition, [entryName]);
  const snapshot = useSyncExternalStore(store.subscribe, () =>
    isEnabled ? store.getSnapshot<Value>(entryName) : LOADING_RESOURCE_SNAPSHOT,
  );

  useEffect(
    () => (isEnabled ? store.watch(entryDefinition) : undefined),
    [entryDefinition, isEnabled, store],
  );
  useOnScreenReturn(() => store.recheckIfStale(entryName));

  const refresh = useCallback(() => store.refresh(entryDefinition), [entryDefinition, store]);
  const updateLoadedValue = useCallback(
    (update: (currentValue: Value) => Value, options?: { shouldCache?: boolean }) =>
      store.updateLoadedValue(entryName, update, options),
    [entryName, store],
  );

  return { ...snapshot, refresh, updateLoadedValue };
}
