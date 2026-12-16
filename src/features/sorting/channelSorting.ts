import { compareChannelsByTitle, type SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import { i18n } from '@/i18n/i18n';

export type ChannelSortOrder = 'alphabetical' | 'relevance' | 'unread' | 'latestUpload';

type ChannelSortOption = { value: ChannelSortOrder; label: string; description: string };

/** Label and description are read when shown, so they are in the app's current language. */
function sortOption(value: ChannelSortOrder): ChannelSortOption {
  return {
    value,
    get label() {
      return i18n.t(`channels.sort.${value}.label`);
    },
    get description() {
      return i18n.t(`channels.sort.${value}.description`);
    },
  };
}

export const CHANNEL_SORT_ORDERS: readonly ChannelSortOption[] = [
  sortOption('relevance'),
  sortOption('unread'),
  sortOption('latestUpload'),
  sortOption('alphabetical'),
];

/** Everything needed to sort, beyond the channels themselves. Missing data sorts last. */
export type ChannelSortData = {
  /** Position of each channel in YouTube's list of unread channels (0 = first). */
  unreadRankByChannelId: ReadonlyMap<string, number>;
  latestUploadAtByChannelId: ReadonlyMap<string, number | null>;
};

export function buildRankByChannelId(channelIdsInApiOrder: readonly string[]): Map<string, number> {
  return new Map(channelIdsInApiOrder.map((channelId, index) => [channelId, index]));
}

/**
 * Returns a new array sorted by `sortOrder`. The channels are expected in YouTube's relevance
 * order, as the subscription list has them. In the other orders, ties and channels without data
 * go by title.
 */
export function sortChannels(
  channels: readonly SubscribedChannel[],
  sortOrder: ChannelSortOrder,
  sortData: ChannelSortData,
): SubscribedChannel[] {
  if (sortOrder === 'relevance') {
    return [...channels];
  }

  const compareByOrder = buildComparator(sortOrder, sortData);

  return [...channels].sort(
    (firstChannel, secondChannel) =>
      compareByOrder(firstChannel, secondChannel) ||
      compareChannelsByTitle(firstChannel, secondChannel),
  );
}

type ChannelComparator = (firstChannel: SubscribedChannel, secondChannel: SubscribedChannel) => number;

function buildComparator(
  sortOrder: Exclude<ChannelSortOrder, 'relevance'>,
  sortData: ChannelSortData,
): ChannelComparator {
  switch (sortOrder) {
    case 'alphabetical':
      return () => 0;
    case 'unread':
      // Lower rank first.
      return compareByNumberWithMissingLast(
        (channel) => sortData.unreadRankByChannelId.get(channel.channelId),
        'ascending',
      );
    case 'latestUpload':
      // Newest upload first.
      return compareByNumberWithMissingLast(
        (channel) => sortData.latestUploadAtByChannelId.get(channel.channelId) ?? undefined,
        'descending',
      );
  }
}

function compareByNumberWithMissingLast(
  readValue: (channel: SubscribedChannel) => number | undefined,
  direction: 'ascending' | 'descending',
): ChannelComparator {
  return (firstChannel, secondChannel) => {
    const firstValue = readValue(firstChannel);
    const secondValue = readValue(secondChannel);

    if (firstValue === undefined || secondValue === undefined) {
      return Number(firstValue === undefined) - Number(secondValue === undefined);
    }

    return direction === 'ascending' ? firstValue - secondValue : secondValue - firstValue;
  };
}
