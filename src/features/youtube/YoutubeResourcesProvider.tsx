import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';

import { createYoutubeResourceStorage, YoutubeResourceStore } from './youtubeResourceStore';

const YoutubeResourceStoreContext = createContext<YoutubeResourceStore | null>(null);

type YoutubeResourcesProviderProps = PropsWithChildren<{
  /** The signed-in Google user, whose cached data is used. Remount it for another user. */
  userId: string;
}>;

/**
 * One copy of the account's YouTube API data for all screens (see YoutubeResourceStore). Screens
 * read it with useYoutubeResource.
 */
export function YoutubeResourcesProvider({ userId, children }: YoutubeResourcesProviderProps) {
  const [store] = useState(() => new YoutubeResourceStore(createYoutubeResourceStorage(userId)));

  useEffect(() => () => store.dispose(), [store]);

  return (
    <YoutubeResourceStoreContext.Provider value={store}>
      {children}
    </YoutubeResourceStoreContext.Provider>
  );
}

export function useYoutubeResourceStore(): YoutubeResourceStore {
  const store = useContext(YoutubeResourceStoreContext);

  if (!store) {
    throw new Error('useYoutubeResourceStore must be used inside a YoutubeResourcesProvider.');
  }

  return store;
}
