import { useCallback, useMemo } from 'react';

import type { ChannelVideo } from '@/features/videos/channelVideo';
import { useVideoLengths } from '@/features/videos/useVideoLengths';
import type { VideoLengthAndShape } from '@/features/videos/videoLengthsApi';

import { useHideShortsSetting } from './HideShortsProvider';
import { classifyShort, type ShortsCandidate, type ShortsVerdict } from './shortsClassifier';

const NO_VIDEOS: readonly ChannelVideo[] = [];

export type ShortsFilter = {
  isHidingShorts: boolean;
  setIsHidingShorts: (isHidingShorts: boolean) => void;
  /**
   * Removes the Shorts while Hide Shorts is on; returns the list as it is otherwise. A video
   * whose length is still being looked up is held back too, so a Short never flashes by.
   */
  withoutShorts: <Video extends ChannelVideo>(videos: readonly Video[]) => Video[];
  /** True while Hide Shorts holds back videos whose length is still being looked up. */
  isCheckingLengths: boolean;
  /** True once the setting was read and, while hiding, the missing lengths were looked up. */
  isSettled: boolean;
};

/**
 * Hides Shorts from a list of videos when the user asks to. Videos from the Data API already
 * carry their length and shape; for those from the RSS feeds, which don't, both are looked up
 * (50 per quota unit, stored for good) only while Hide Shorts is on. If the lookup fails, the
 * videos it couldn't tell apart are shown rather than lost.
 */
export function useShortsFilter(videos: readonly ChannelVideo[]): ShortsFilter {
  const { isHidingShorts, isLoaded, setIsHidingShorts } = useHideShortsSetting();
  const { classifyVideo, isCheckingLengths } = useShortsVerdicts(
    isHidingShorts ? videos : NO_VIDEOS,
  );

  const withoutShorts = useCallback(
    <Video extends ChannelVideo>(videosToFilter: readonly Video[]): Video[] => {
      if (!isHidingShorts) {
        return [...videosToFilter];
      }

      return videosToFilter.filter((video) => {
        const verdict = classifyVideo(video);
        return verdict === 'regular' || (verdict === 'unknown' && !isCheckingLengths);
      });
    },
    [classifyVideo, isCheckingLengths, isHidingShorts],
  );

  return {
    isHidingShorts,
    setIsHidingShorts,
    withoutShorts,
    isCheckingLengths,
    isSettled: isLoaded && !isCheckingLengths,
  };
}

type ShortsVerdicts = {
  /** Tells whether one of the videos is a Short, as far as is known now. */
  classifyVideo: (video: ChannelVideo) => ShortsVerdict;
  /** True while lengths are still being looked up. */
  isCheckingLengths: boolean;
};

/** Tells Shorts apart whatever the Hide Shorts setting, looking up the lengths it needs. */
export function useShortsVerdicts(videos: readonly ChannelVideo[]): ShortsVerdicts {
  const videoIdsWithoutLength = useMemo(() => findVideoIdsWithoutLength(videos), [videos]);
  const { lengthsByVideoId, isSettled } = useVideoLengths(videoIdsWithoutLength);

  const classifyVideo = useCallback(
    (video: ChannelVideo) =>
      classifyShort({
        title: video.title,
        description: video.description,
        ...findLengthAndShape(video, lengthsByVideoId),
      }),
    [lengthsByVideoId],
  );

  return { classifyVideo, isCheckingLengths: !isSettled };
}

/**
 * The video's own length and shape when the Data API gave them, else the ones looked up. The
 * length is null when the video has none (live), undefined while it is still unknown.
 */
function findLengthAndShape(
  video: ChannelVideo,
  lengthsByVideoId: ReadonlyMap<string, VideoLengthAndShape>,
): Pick<ShortsCandidate, 'durationSeconds' | 'isVerticalOrSquare'> {
  if (video.durationSeconds !== null || video.liveStatus !== 'none') {
    return { durationSeconds: video.durationSeconds, isVerticalOrSquare: video.isVerticalOrSquare };
  }

  const lookedUpLength = lengthsByVideoId.get(video.videoId);
  return {
    durationSeconds: lookedUpLength?.durationSeconds,
    isVerticalOrSquare: lookedUpLength?.isVerticalOrSquare,
  };
}

/** Feed videos have no length; live streams and premieres have none to look up. */
function findVideoIdsWithoutLength(videos: readonly ChannelVideo[]): string[] {
  return videos
    .filter((video) => video.durationSeconds === null && video.liveStatus === 'none')
    .map((video) => video.videoId);
}
