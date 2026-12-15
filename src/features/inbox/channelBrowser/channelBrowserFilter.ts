import {
  findFolder,
  getFolderIdsOfChannel,
  type FolderLibrary,
} from '@/features/folders/folderLibrary';
import { getUnassignedChannels } from '@/features/folders/folderViews';
import type { SubscribedChannel } from '@/features/subscriptions/subscribedChannel';
import { getChannelIdsInAnyTopic, getTopicChannels } from '@/features/topics/topicChannels';

/** Stands for the channels in no topic, beside the topics' folder ids. */
export const UNASSIGNED_TOPIC_KEY = 'unassigned';

/**
 * What the TV's channel browser lists, picked in its Search dialog: the channels of any of the
 * chosen topics (every channel when none is chosen) whose name matches the keywords.
 */
export type ChannelBrowserFilter = {
  /** Folder ids, and UNASSIGNED_TOPIC_KEY. */
  topicKeys: readonly string[];
  query: string;
};

export const NO_CHANNEL_BROWSER_FILTER: ChannelBrowserFilter = { topicKeys: [], query: '' };

/** Whether the filter leaves channels out, so the list should say it doesn't show them all. */
export function isFilteringChannels({ topicKeys, query }: ChannelBrowserFilter): boolean {
  return topicKeys.length > 0 || query !== '';
}

/**
 * Most channels whose feeds make "New in topics" for Unassigned, the first ones in the list's
 * order. Unassigned can hold hundreds of channels, and every feed is a request on a small TV.
 */
export const MAX_UNASSIGNED_LATEST_UPLOADS_CHANNELS = 50;

/** Drops topics deleted since they were chosen, and Unassigned once no channel is left in it. */
export function resolveTopicKeys(
  library: FolderLibrary,
  topicKeys: readonly string[],
  hasUnassignedChannels: boolean,
): string[] {
  return topicKeys.filter((topicKey) =>
    topicKey === UNASSIGNED_TOPIC_KEY
      ? hasUnassignedChannels
      : findFolder(library, topicKey) !== undefined,
  );
}

/**
 * The channels of the chosen topics, each once. One topic keeps its own order, pinned channels
 * first; several keep the inbox's sort order. No topic means every channel.
 */
export function getChannelsOfTopics(
  library: FolderLibrary,
  subscribedChannels: readonly SubscribedChannel[],
  topicKeys: readonly string[],
): SubscribedChannel[] {
  if (topicKeys.length === 0) {
    return [...subscribedChannels];
  }

  if (topicKeys.length === 1) {
    return getChannelsOfTopic(library, subscribedChannels, topicKeys[0]);
  }

  const chosenTopicKeys = new Set(topicKeys);
  return subscribedChannels.filter((channel) => {
    const folderIds = getFolderIdsOfChannel(library, channel.channelId);
    return folderIds.length === 0
      ? chosenTopicKeys.has(UNASSIGNED_TOPIC_KEY)
      : folderIds.some((folderId) => chosenTopicKeys.has(folderId));
  });
}

function getChannelsOfTopic(
  library: FolderLibrary,
  subscribedChannels: readonly SubscribedChannel[],
  topicKey: string,
): SubscribedChannel[] {
  if (topicKey === UNASSIGNED_TOPIC_KEY) {
    return getUnassignedChannels(library, subscribedChannels);
  }

  const folder = findFolder(library, topicKey);
  return folder ? getTopicChannels(library, folder, subscribedChannels) : [];
}

/**
 * The channels whose free RSS feeds are merged into the "New in topics" row: the chosen topics'
 * channels, with at most the first MAX_UNASSIGNED_LATEST_UPLOADS_CHANNELS of Unassigned. With no
 * topic chosen, the channels in any topic: the same feeds the Topics tab reads and caches.
 * Reading every subscription's feed would be hundreds of requests an hour on a Chromecast.
 */
export function getLatestUploadsChannelIds(
  library: FolderLibrary,
  subscribedChannels: readonly SubscribedChannel[],
  topicKeys: readonly string[],
): string[] {
  if (topicKeys.length === 0) {
    return getChannelIdsInAnyTopic(library, subscribedChannels);
  }

  const unassignedChannelIds = new Set(
    topicKeys.includes(UNASSIGNED_TOPIC_KEY)
      ? getUnassignedChannels(library, subscribedChannels)
          .slice(0, MAX_UNASSIGNED_LATEST_UPLOADS_CHANNELS)
          .map((channel) => channel.channelId)
      : [],
  );

  return getChannelsOfTopics(library, subscribedChannels, topicKeys)
    .filter(
      (channel) =>
        getFolderIdsOfChannel(library, channel.channelId).length > 0 ||
        unassignedChannelIds.has(channel.channelId),
    )
    .map((channel) => channel.channelId);
}
