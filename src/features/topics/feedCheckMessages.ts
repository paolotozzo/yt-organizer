import type { ChannelFeedVideos, FeedCheckProgress } from './useChannelFeedVideos';

/** "Checking new uploads… 12 of 80 channels". */
export function describeCheckProgress({ checkedCount, totalCount }: FeedCheckProgress): string {
  return `Checking new uploads… ${checkedCount} of ${totalCount} channels`;
}

/**
 * Says that some channels may miss their newest videos, or null when all were checked. They are
 * tried again on their own (see ChannelFeedStore).
 */
export function describeUncheckedChannels({
  uncheckedChannelCount,
}: Pick<ChannelFeedVideos, 'uncheckedChannelCount'>): string | null {
  if (uncheckedChannelCount === 0) {
    return null;
  }

  const channels = uncheckedChannelCount === 1 ? '1 channel' : `${uncheckedChannelCount} channels`;
  return `${channels} couldn't be checked, trying again soon`;
}
