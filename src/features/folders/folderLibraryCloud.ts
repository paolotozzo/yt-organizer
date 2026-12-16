import {
  readBoolean,
  readLiveEntries,
  readNumber,
  readString,
  readStringArray,
  type CloudDocument,
  type CloudValue,
} from '@/features/sync/cloudDocument';
import { CLOUD_DOCUMENT_IDS, type CloudSyncAdapter } from '@/features/sync/cloudSyncAdapter';

import type { FolderLibrary, TopicFolder } from './folderLibrary';
import type { FolderLibraryAction } from './folderLibraryReducer';

/**
 * Topics in the cloud: one entry per topic, keyed by its id, holding its channels as a map, so a
 * channel added on the phone and another removed on the TV both stay. A deleted topic leaves a
 * tombstone (`deletedAt`), so a device that still had it offline can't bring it back.
 *
 *   { topics: { [topicId]: { name, isPinned, order, pinnedChannelIds, channels: { [id]: true } } } }
 */

type CloudTopic = {
  name: string;
  isPinned: boolean;
  /** Position in the topic list; ties, e.g. after moves on two devices, are broken by id. */
  order: number;
  pinnedChannelIds: string[];
  channelIds: string[];
};

/**
 * A subscriptions refresh removing more channels than this from topics is taken for an incomplete
 * answer from YouTube, which has happened, and is not synced. Unsubscribing a few channels at a
 * time still syncs.
 */
const MAX_CHANNELS_FORGOTTEN_AT_ONCE = 5;
const MAX_SHARE_OF_CHANNELS_FORGOTTEN_AT_ONCE = 0.1;

export const folderLibraryCloudAdapter: CloudSyncAdapter<FolderLibrary, FolderLibraryAction> = {
  documentId: CLOUD_DOCUMENT_IDS.topics,
  toDocument: folderLibraryToDocument,
  readDocument: (data) => topicsToDocument(readCloudTopics(data)),
  fromDocument: (document) => folderLibraryFromTopics(readCloudTopics(document)),
  mergeForFirstSync: (localDocument, cloudDocument) =>
    topicsToDocument(mergeTopics(readCloudTopics(localDocument), readCloudTopics(cloudDocument))),
  isTombstonedPath: (path) => path.length === 2 && path[0] === 'topics',
  isSuspiciousChange: (action, previousLibrary, nextLibrary) =>
    action.type === 'subscriptionsRefreshed' &&
    isTooManyChannelsForgotten(previousLibrary, nextLibrary),
  isRecheckAction: (action) => action.type === 'subscriptionsRefreshed',
};

export function folderLibraryToDocument(library: FolderLibrary): CloudDocument {
  const channelIdsByFolderId = new Map<string, string[]>();

  for (const [channelId, folderIds] of Object.entries(library.folderIdsByChannelId)) {
    for (const folderId of folderIds) {
      channelIdsByFolderId.set(folderId, [
        ...(channelIdsByFolderId.get(folderId) ?? []),
        channelId,
      ]);
    }
  }

  return topicsToDocument(
    new Map(
      library.folders.map((folder, index) => [
        folder.id,
        {
          name: folder.name,
          isPinned: folder.isPinned,
          order: index,
          pinnedChannelIds: folder.pinnedChannelIds,
          channelIds: channelIdsByFolderId.get(folder.id) ?? [],
        },
      ]),
    ),
  );
}

function topicsToDocument(topics: ReadonlyMap<string, CloudTopic>): CloudDocument {
  const topicEntries: Record<string, CloudValue> = {};

  for (const [topicId, topic] of topics) {
    topicEntries[topicId] = {
      name: topic.name,
      isPinned: topic.isPinned,
      order: topic.order,
      pinnedChannelIds: topic.pinnedChannelIds,
      channels: Object.fromEntries(topic.channelIds.map((channelId) => [channelId, true])),
    };
  }

  return { topics: topicEntries };
}

function readCloudTopics(data: unknown): Map<string, CloudTopic> {
  const topicsValue =
    typeof data === 'object' && data !== null ? (data as Record<string, unknown>).topics : null;
  const topics = new Map<string, CloudTopic>();

  for (const [topicId, value] of readLiveEntries(topicsValue)) {
    const channels =
      typeof value.channels === 'object' && value.channels !== null ? value.channels : {};

    topics.set(topicId, {
      name: readString(value.name, 'Topic'),
      isPinned: readBoolean(value.isPinned, false),
      order: readNumber(value.order, Number.MAX_SAFE_INTEGER),
      pinnedChannelIds: readStringArray(value.pinnedChannelIds),
      channelIds: Object.keys(channels).filter(
        (channelId) => (channels as Record<string, unknown>)[channelId] === true,
      ),
    });
  }

  return topics;
}

/** Pinned topics first, as the library requires, then by order, then by id. */
function sortTopics(topics: ReadonlyMap<string, CloudTopic>): [string, CloudTopic][] {
  return [...topics].sort(
    ([firstId, first], [secondId, second]) =>
      Number(second.isPinned) - Number(first.isPinned) ||
      first.order - second.order ||
      firstId.localeCompare(secondId),
  );
}

function folderLibraryFromTopics(topics: ReadonlyMap<string, CloudTopic>): FolderLibrary {
  const sortedTopics = sortTopics(topics);
  const folderIdsByChannelId: Record<string, string[]> = {};

  for (const [topicId, topic] of sortedTopics) {
    for (const channelId of topic.channelIds) {
      folderIdsByChannelId[channelId] = [...(folderIdsByChannelId[channelId] ?? []), topicId];
    }
  }

  const folders: TopicFolder[] = sortedTopics.map(([topicId, topic]) => ({
    id: topicId,
    name: topic.name,
    isPinned: topic.isPinned,
    pinnedChannelIds: topic.pinnedChannelIds.filter((channelId) =>
      topic.channelIds.includes(channelId),
    ),
  }));

  return { folders, folderIdsByChannelId };
}

/**
 * The first sync of a device that already had topics: topics with the same id or the same name
 * (in any case) become one, with the channels and pins of both. The cloud's names, order and
 * ids win; topics only this device had come after the cloud's.
 */
export function mergeTopics(
  localTopics: ReadonlyMap<string, CloudTopic>,
  cloudTopics: ReadonlyMap<string, CloudTopic>,
): Map<string, CloudTopic> {
  const merged = new Map(cloudTopics);
  const cloudIdByName = new Map(
    [...cloudTopics].map(([topicId, topic]) => [normalizeName(topic.name), topicId]),
  );
  let nextOrder = Math.max(-1, ...[...cloudTopics.values()].map((topic) => topic.order)) + 1;

  for (const [localId, localTopic] of sortTopics(localTopics)) {
    const matchingId = cloudTopics.has(localId)
      ? localId
      : cloudIdByName.get(normalizeName(localTopic.name));
    const cloudTopic = matchingId ? merged.get(matchingId) : undefined;

    if (matchingId && cloudTopic) {
      merged.set(matchingId, {
        ...cloudTopic,
        isPinned: cloudTopic.isPinned || localTopic.isPinned,
        pinnedChannelIds: union(cloudTopic.pinnedChannelIds, localTopic.pinnedChannelIds),
        channelIds: union(cloudTopic.channelIds, localTopic.channelIds),
      });
    } else {
      merged.set(localId, { ...localTopic, order: nextOrder });
      nextOrder += 1;
    }
  }

  return merged;
}

function isTooManyChannelsForgotten(previous: FolderLibrary, next: FolderLibrary): boolean {
  const previousCount = Object.keys(previous.folderIdsByChannelId).length;
  const forgottenCount = previousCount - Object.keys(next.folderIdsByChannelId).length;

  return (
    forgottenCount > MAX_CHANNELS_FORGOTTEN_AT_ONCE &&
    forgottenCount > previousCount * MAX_SHARE_OF_CHANNELS_FORGOTTEN_AT_ONCE
  );
}

function normalizeName(name: string): string {
  return name.trim().toLocaleLowerCase();
}

function union(first: readonly string[], second: readonly string[]): string[] {
  return [...new Set([...first, ...second])];
}
