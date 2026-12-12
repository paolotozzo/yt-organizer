import type { ChannelFeedVideos } from '@/features/topics/useChannelFeedVideos';
import type { YoutubeResourceProblem } from '@/features/youtube/youtubeResource';

/** Shown while new videos wait for their lengths before Hide Shorts lets them through. */
export const SHORTS_CHECK_MESSAGE = 'Checking new videos for Shorts…';

/** What a list holds, as named in "Showing videos from 10:42". */
export type ListedThings = 'videos' | 'playlists' | 'channels';

type DataStatus = {
  feeds: Pick<
    ChannelFeedVideos,
    'checkProgress' | 'channelCount' | 'uncheckedChannelCount' | 'videosUpdatedAt'
  >;
  /** Hide Shorts holds back videos whose length is still being looked up. */
  isCheckingForShorts: boolean;
  /** What the line says while there is nothing to report. */
  usualText: string;
  now: number;
};

/**
 * The status line of every screen built from channel feeds, on the phone and the TV. Being
 * offline is left to the banner, which shows above all of them.
 */
export function describeDataStatus({
  feeds,
  isCheckingForShorts,
  usualText,
  now,
}: DataStatus): string {
  const { checkProgress, channelCount, uncheckedChannelCount, videosUpdatedAt } = feeds;

  if (checkProgress) {
    const { checkedCount, totalCount } = checkProgress;
    return `Checking new uploads… ${checkedCount} of ${totalCount} channels`;
  }

  if (isCheckingForShorts) {
    return SHORTS_CHECK_MESSAGE;
  }

  const haveAllChecksFailed = channelCount > 0 && uncheckedChannelCount === channelCount;

  if (haveAllChecksFailed && videosUpdatedAt !== null) {
    return describeFailedRefresh('videos', videosUpdatedAt, now);
  }

  return describeUncheckedChannels(uncheckedChannelCount) ?? usualText;
}

/**
 * Says that some channels may miss their newest videos, or null when all were checked. They are
 * tried again on their own (see ChannelFeedStore).
 */
export function describeUncheckedChannels(uncheckedChannelCount: number): string | null {
  if (uncheckedChannelCount === 0) {
    return null;
  }

  const channels = uncheckedChannelCount === 1 ? '1 channel' : `${uncheckedChannelCount} channels`;
  return `${channels} couldn't be checked, trying again soon`;
}

/**
 * Says that a list from the YouTube API may be out of date, or null when it isn't. A list with
 * nothing to show has its own error message instead.
 */
export function describeResourceProblem(
  problem: YoutubeResourceProblem | null,
  listedThings: ListedThings,
  now: number,
): string | null {
  return problem && problem.shownValueUpdatedAt !== null
    ? describeFailedRefresh(listedThings, problem.shownValueUpdatedAt, now)
    : null;
}

function describeFailedRefresh(listedThings: ListedThings, updatedAt: number, now: number): string {
  return `Couldn't refresh. Showing ${listedThings} from ${formatUpdateTime(updatedAt, now)}.`;
}

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

/** "10:42" for today, "5 Dec, 10:42" for any other day. */
function formatUpdateTime(updatedAt: number, now: number): string {
  const date = new Date(updatedAt);
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const time = `${date.getHours()}:${minutes}`;

  return date.toDateString() === new Date(now).toDateString()
    ? time
    : `${date.getDate()} ${MONTH_NAMES[date.getMonth()]}, ${time}`;
}
