import { useEffect, useState } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { useChannelFeedStore } from '@/features/topics/ChannelFeedsProvider';

import { fetchFullDescription, getRememberedFullDescription } from './fullVideoDescription';
import type { QueuedVideo } from './WatchQueueProvider';

/** A full description fetched for one video, so another video never shows it. */
type FetchedDescription = { videoId: string; description: string };

/**
 * The video's description as the player shows it and reads chapters from. A description
 * shortened in the cache is shown as is at first and replaced by the full text once fetched.
 */
export function useFullVideoDescription(video: QueuedVideo): string | undefined {
  const { getAccessToken } = useAuth();
  const feedStore = useChannelFeedStore();
  const [fetchedDescription, setFetchedDescription] = useState<FetchedDescription | null>(null);
  const { videoId, channelId, isDescriptionTruncated } = video;
  const rememberedDescription = getRememberedFullDescription(videoId);

  useEffect(() => {
    if (!isDescriptionTruncated || getRememberedFullDescription(videoId) !== undefined) {
      return;
    }

    let isCurrent = true;

    fetchFullDescription(videoId, channelId, {
      getFeedNow: (feedChannelId, areUsable) => feedStore.getFeedNow(feedChannelId, areUsable),
      getAccessToken,
    })
      .then((description) => {
        if (isCurrent && description !== null) {
          setFetchedDescription({ videoId, description });
        }
      })
      .catch((error: unknown) =>
        console.warn(`Could not fetch the full description of video ${videoId}`, error),
      );

    return () => {
      isCurrent = false;
    };
  }, [channelId, feedStore, getAccessToken, isDescriptionTruncated, videoId]);

  if (!isDescriptionTruncated) {
    return video.description;
  }

  if (fetchedDescription?.videoId === videoId) {
    return fetchedDescription.description;
  }

  return rememberedDescription ?? video.description;
}
