import {
  getFolderIdsOfChannel,
  type FolderLibrary,
  type TopicFolder,
} from '@/features/folders/folderLibrary';
import { getFolderContents } from '@/features/folders/folderViews';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';

/** The channels of a topic, pinned ones first, then the rest in the inbox's sort order. */
export function getTopicChannels(
  library: FolderLibrary,
  folder: TopicFolder,
  subscribedChannels: readonly SubscribedChannel[],
): SubscribedChannel[] {
  const { pinnedChannels, otherChannels } = getFolderContents(library, folder, subscribedChannels);
  return [...pinnedChannels, ...otherChannels];
}

/** Every channel that is in at least one topic, once each, in the inbox's sort order. */
export function getChannelIdsInAnyTopic(
  library: FolderLibrary,
  subscribedChannels: readonly SubscribedChannel[],
): string[] {
  return subscribedChannels
    .filter((channel) => getFolderIdsOfChannel(library, channel.channelId).length > 0)
    .map((channel) => channel.channelId);
}
