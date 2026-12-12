import { useMemo, useState } from 'react';

import type { ChannelVideo } from '@/features/videos/channelVideo';
import { useVideoLengths } from '@/features/videos/useVideoLengths';
import { VIDEO_IDS_PER_REQUEST } from '@/features/videos/videoLengthsApi';

/**
 * Whether the current video of the queue is Made for Kids, which YouTube's developer policies
 * require knowing before embedding it. Videos from the Data API carry it; for the others (RSS
 * feeds, older saved videos) it comes from the same stored lookup as video lengths, asked for
 * the current video and the ones around it at once (50 per quota unit), so moving through the
 * queue usually needs no request. Null while it is being looked up. If YouTube can't be
 * reached or doesn't say, the video is treated as Made for Kids, so it plays without tracking.
 */
export function useMadeForKidsStatus(
  queue: readonly ChannelVideo[],
  queueIndex: number,
): boolean | null {
  const currentVideo = queue[queueIndex];
  const videoIdsToLookUp = useMemo(
    () => findVideoIdsWithoutMadeForKidsStatus(queue, queueIndex),
    [queue, queueIndex],
  );
  const { lengthsByVideoId, isSettled } = useVideoLengths(videoIdsToLookUp);
  const [answer, setAnswer] = useState<MadeForKidsAnswer | null>(null);

  if (currentVideo.isMadeForKids !== undefined) {
    return currentVideo.isMadeForKids;
  }

  if (answer?.videoId === currentVideo.videoId) {
    return answer.isMadeForKids;
  }

  const lookedUpStatus = lengthsByVideoId.get(currentVideo.videoId)?.isMadeForKids;

  if (typeof lookedUpStatus !== 'boolean' && !isSettled) {
    return null;
  }

  const isMadeForKids = lookedUpStatus ?? true;
  setAnswer({ videoId: currentVideo.videoId, isMadeForKids });
  return isMadeForKids;
}

/** Kept for as long as the video plays: a later lookup must not swap its player midway. */
type MadeForKidsAnswer = { videoId: string; isMadeForKids: boolean };

/** The current video first, then the ones after it, then the ones before, up to one request. */
function findVideoIdsWithoutMadeForKidsStatus(
  queue: readonly ChannelVideo[],
  queueIndex: number,
): string[] {
  return [...queue.slice(queueIndex), ...queue.slice(0, queueIndex)]
    .filter((video) => video.isMadeForKids === undefined)
    .slice(0, VIDEO_IDS_PER_REQUEST)
    .map((video) => video.videoId);
}
