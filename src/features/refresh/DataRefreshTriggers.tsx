import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';

import { useOnBackOnline } from '@/features/network/networkStatus';
import { useChannelFeedStore } from '@/features/topics/ChannelFeedsProvider';
import { useVideoLengthStore } from '@/features/videos/VideoLengthsProvider';
import { OPEN_APP_RECHECK_INTERVAL_MILLISECONDS } from '@/features/youtube/freshnessPolicy';
import { useYoutubeResourceStore } from '@/features/youtube/YoutubeResourcesProvider';

/**
 * The one place that decides when the data on screen is looked at again without anyone asking:
 * when the app comes back to the foreground, when the device is back online, and every few
 * minutes while the app stays open, as it can for days on a TV. Each store then requests only
 * what is past its maximum age. Renders nothing; mounted once.
 */
export function DataRefreshTriggers(): null {
  const channelFeedStore = useChannelFeedStore();
  const youtubeResourceStore = useYoutubeResourceStore();
  const videoLengthStore = useVideoLengthStore();

  const recheckWatchedData = useCallback(() => {
    channelFeedStore.recheckWatched();
    youtubeResourceStore.recheckWatched();
    videoLengthStore.recheckWatched();
  }, [channelFeedStore, videoLengthStore, youtubeResourceStore]);

  useOnBackOnline(() => {
    channelFeedStore.retryFailedFeeds();
    youtubeResourceStore.retryFailed();
    videoLengthStore.retryFailed();
    recheckWatchedData();
  });

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (appState) => {
      if (appState === 'active') {
        recheckWatchedData();
      }
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') {
        recheckWatchedData();
      }
    }, OPEN_APP_RECHECK_INTERVAL_MILLISECONDS);

    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [recheckWatchedData]);

  return null;
}
