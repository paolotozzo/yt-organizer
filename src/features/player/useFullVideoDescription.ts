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
 * Videos opened from Continue watching or a saved list carry no description at all (they are
 * stored without one), so theirs is fetched the same way.
 */
export function useFullVideoDescription(video: QueuedVideo): string | undefined {
  return useFullVideoDescriptionState(video).description;
}

export type FullVideoDescriptionState = {
  /** Undefined while it loads, or when it couldn't be fetched. */
  description: string | undefined;
  /** The description is missing and couldn't be fetched (no connection, quota, not found). */
  hasFailed: boolean;
};

/** useFullVideoDescription, also telling a failed fetch apart from one still loading. */
export function useFullVideoDescriptionState(video: QueuedVideo): FullVideoDescriptionState {
  const { getAccessToken } = useAuth();
  const feedStore = useChannelFeedStore();
  const [fetchedDescription, setFetchedDescription] = useState<FetchedDescription | null>(null);
  const [failedVideoId, setFailedVideoId] = useState<string | null>(null);
  const { videoId, channelId } = video;
  const needsFullDescription =
    video.isDescriptionTruncated === true || video.description === undefined;
  const rememberedDescription = getRememberedFullDescription(videoId);

  useEffect(() => {
    if (!needsFullDescription || getRememberedFullDescription(videoId) !== undefined) {
      return;
    }

    let isCurrent = true;

    fetchFullDescription(videoId, channelId, {
      getFeedNow: (feedChannelId, areUsable) => feedStore.getFeedNow(feedChannelId, areUsable),
      getAccessToken,
    })
      .then((description) => {
        if (!isCurrent) {
          return;
        }

        if (description !== null) {
          setFetchedDescription({ videoId, description });
        } else {
          setFailedVideoId(videoId);
        }
      })
      .catch((error: unknown) => {
        console.warn(`Could not fetch the full description of video ${videoId}`, error);

        if (isCurrent) {
          setFailedVideoId(videoId);
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [channelId, feedStore, getAccessToken, needsFullDescription, videoId]);

  if (!needsFullDescription) {
    return { description: video.description, hasFailed: false };
  }

  if (fetchedDescription?.videoId === videoId) {
    return { description: fetchedDescription.description, hasFailed: false };
  }

  const description = rememberedDescription ?? video.description;
  return { description, hasFailed: description === undefined && failedVideoId === videoId };
}
