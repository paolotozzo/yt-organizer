import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';

import { useOnNetworkReconnect } from '@/features/network/networkStatus';

import { ChannelFeedStore } from './channelFeedStore';
import { createChannelFeedSources } from './channelFeedVideosLoader';

const ChannelFeedStoreContext = createContext<ChannelFeedStore | null>(null);

type ChannelFeedsProviderProps = PropsWithChildren<{
  /** The signed-in Google user, whose cached feeds are used. Remount it for another user. */
  userId: string;
}>;

/**
 * One copy of the channels' upload feeds for all screens, so no two of them show different
 * videos (see ChannelFeedStore). Screens read it with useChannelFeedVideos.
 */
export function ChannelFeedsProvider({ userId, children }: ChannelFeedsProviderProps) {
  const [store] = useState(() => new ChannelFeedStore(createChannelFeedSources(userId)));

  useEffect(() => () => store.dispose(), [store]);
  useOnNetworkReconnect(() => store.retryFailedFeeds());

  return (
    <ChannelFeedStoreContext.Provider value={store}>{children}</ChannelFeedStoreContext.Provider>
  );
}

export function useChannelFeedStore(): ChannelFeedStore {
  const store = useContext(ChannelFeedStoreContext);

  if (!store) {
    throw new Error('useChannelFeedStore must be used inside a ChannelFeedsProvider.');
  }

  return store;
}
