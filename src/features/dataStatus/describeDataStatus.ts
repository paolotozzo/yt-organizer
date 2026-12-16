import { formatTimeOrDay } from '@/i18n/formatting';
import type { ChannelFeedVideos } from '@/features/topics/useChannelFeedVideos';
import type { YoutubeResourceProblem } from '@/features/youtube/youtubeResource';
import { i18n } from '@/i18n/i18n';

/** Shown while new videos wait for their lengths before Hide Shorts lets them through. */
export function describeShortsCheck(): string {
  return i18n.t('dataStatus.checkingShorts');
}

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
    return i18n.t('dataStatus.checkingUploads', { checkedCount, count: totalCount });
  }

  if (isCheckingForShorts) {
    return describeShortsCheck();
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

  return i18n.t('dataStatus.uncheckedChannels', { count: uncheckedChannelCount });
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
  return i18n.t(`dataStatus.refreshFailed.${listedThings}`, { time: formatTimeOrDay(updatedAt, now) });
}
