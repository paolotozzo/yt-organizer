import { useMemo } from "react";

import { useRemoteFlags } from "@/features/flags/RemoteFlagsProvider";
import type { ChannelVideosByChannelId } from "@/features/topics/channelFeedStore";
import { useChannelFeedVideos } from "@/features/topics/useChannelFeedVideos";

import { useHideShortsSetting } from "./HideShortsProvider";
import {
  addLongVideos,
  findShortsHeavyChannelIds,
  mapLongVideoFeedIds,
} from "./longVideoFeeds";

const NO_FEED_IDS: readonly string[] = [];

/**
 * The channels' feed videos, plus, while Hide Shorts is on, the newest regular videos of the
 * channels whose feed is mostly Shorts, read from their free long-video feeds. Those feeds rely
 * on an undocumented playlist, so `useUploadSplitPlaylists` turns them off; when one fails, the
 * channel keeps just its own feed, as before.
 */
export function useWithLongVideoFeeds(
  channelIds: readonly string[],
  videosByChannelId: ChannelVideosByChannelId,
): ChannelVideosByChannelId {
  const { isHidingShorts } = useHideShortsSetting();
  const { useUploadSplitPlaylists } = useRemoteFlags();
  const isEnabled = isHidingShorts && useUploadSplitPlaylists;

  const longVideoFeedIdByChannelId = useMemo(
    () =>
      isEnabled
        ? mapLongVideoFeedIds(
            findShortsHeavyChannelIds(channelIds, videosByChannelId),
          )
        : new Map<string, string>(),
    [channelIds, isEnabled, videosByChannelId],
  );
  const longVideoFeedIds = useMemo(
    () =>
      longVideoFeedIdByChannelId.size > 0
        ? [...longVideoFeedIdByChannelId.values()]
        : NO_FEED_IDS,
    [longVideoFeedIdByChannelId],
  );
  const longVideoFeeds = useChannelFeedVideos(longVideoFeedIds);

  return useMemo(
    () =>
      addLongVideos(
        videosByChannelId,
        longVideoFeedIdByChannelId,
        longVideoFeeds.videosByChannelId,
      ),
    [
      longVideoFeedIdByChannelId,
      longVideoFeeds.videosByChannelId,
      videosByChannelId,
    ],
  );
}
