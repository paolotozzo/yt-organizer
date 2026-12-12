import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { youtubeCacheEntryNames } from '@/features/youtube/freshnessPolicy';
import { readCachedEntry, writeCachedEntry } from '@/features/youtube/youtubeDataCache';

import { isVideoLengthRecord } from './videoLengthCache';
import { fetchVideoLengthsAndShapes } from './videoLengthsApi';
import { VideoLengthStore, type VideoLengthSources } from './videoLengthStore';

const VideoLengthStoreContext = createContext<VideoLengthStore | null>(null);

type VideoLengthsProviderProps = PropsWithChildren<{
  /** The signed-in Google user, whose stored lengths are used. Remount it for another user. */
  userId: string;
}>;

/** One copy of the known video lengths for all screens (see VideoLengthStore). */
export function VideoLengthsProvider({ userId, children }: VideoLengthsProviderProps) {
  const { getAccessToken } = useAuth();
  const [store] = useState(
    () => new VideoLengthStore(createVideoLengthSources(userId, getAccessToken)),
  );

  useEffect(() => () => store.dispose(), [store]);

  return (
    <VideoLengthStoreContext.Provider value={store}>{children}</VideoLengthStoreContext.Provider>
  );
}

export function useVideoLengthStore(): VideoLengthStore {
  const store = useContext(VideoLengthStoreContext);

  if (!store) {
    throw new Error('useVideoLengthStore must be used inside a VideoLengthsProvider.');
  }

  return store;
}

function createVideoLengthSources(
  userId: string,
  getAccessToken: () => Promise<string>,
): VideoLengthSources {
  return {
    readRecord: async () => {
      const entry = await readCachedEntry(
        userId,
        youtubeCacheEntryNames.videoLengths,
        isVideoLengthRecord,
      );
      return entry?.value ?? {};
    },
    saveRecord: (record) => writeCachedEntry(userId, youtubeCacheEntryNames.videoLengths, record),
    fetchLengths: async (videoIds) =>
      fetchVideoLengthsAndShapes(await getAccessToken(), videoIds),
  };
}
