import {
  readLiveEntries,
  readNumber,
  readNumberMap,
  readString,
  type CloudDocument,
  type CloudValue,
} from '@/features/sync/cloudDocument';
import { CLOUD_DOCUMENT_IDS, type CloudSyncAdapter } from '@/features/sync/cloudSyncAdapter';

import type { SavedVideoLibraryAction } from './savedVideoLibraryReducer';
import type {
  SavedVideo,
  SavedVideoLibrary,
  SavedVideoList,
  SavedVideoReference,
} from './savedVideoLists';

/**
 * Saved lists in the cloud: which videos each list holds and when they were saved. YouTube's
 * details of the videos stay on each device, which fetches them (see SavedVideoListsProvider);
 * a video saved on another device waits in `videosAwaitingDetails` until then. A deleted list
 * leaves a tombstone, so a device that still had it offline can't bring it back.
 *
 *   { lists: { [listId]: { name, order, videos: { [videoId]: savedAt } } } }
 */

type CloudList = {
  name: string;
  order: number;
  savedAtByVideoId: Record<string, number>;
};

export const savedVideoLibraryCloudAdapter: CloudSyncAdapter<
  SavedVideoLibrary,
  SavedVideoLibraryAction
> = {
  documentId: CLOUD_DOCUMENT_IDS.savedLists,
  toDocument: savedVideoLibraryToDocument,
  readDocument: (data) => listsToDocument(readCloudLists(data)),
  fromDocument: (document, localLibrary) =>
    savedVideoLibraryFromLists(readCloudLists(document), localLibrary),
  mergeForFirstSync: (localDocument, cloudDocument) =>
    listsToDocument(mergeLists(readCloudLists(localDocument), readCloudLists(cloudDocument))),
  isTombstonedPath: (path) => path.length === 2 && path[0] === 'lists',
};

export function savedVideoLibraryToDocument(library: SavedVideoLibrary): CloudDocument {
  return listsToDocument(
    new Map(
      library.lists.map((list, index) => [
        list.id,
        {
          name: list.name,
          order: index,
          savedAtByVideoId: Object.fromEntries(
            [...list.videos, ...list.videosAwaitingDetails].map((video) => [
              video.videoId,
              video.savedAt,
            ]),
          ),
        },
      ]),
    ),
  );
}

function listsToDocument(lists: ReadonlyMap<string, CloudList>): CloudDocument {
  const listEntries: Record<string, CloudValue> = {};

  for (const [listId, list] of lists) {
    listEntries[listId] = { name: list.name, order: list.order, videos: list.savedAtByVideoId };
  }

  return { lists: listEntries };
}

function readCloudLists(data: unknown): Map<string, CloudList> {
  const listsValue =
    typeof data === 'object' && data !== null ? (data as Record<string, unknown>).lists : null;

  return new Map(
    readLiveEntries(listsValue).map(([listId, value]) => [
      listId,
      {
        name: readString(value.name, 'List'),
        order: readNumber(value.order, Number.MAX_SAFE_INTEGER),
        savedAtByVideoId: readNumberMap(value.videos),
      },
    ]),
  );
}

function sortLists(lists: ReadonlyMap<string, CloudList>): [string, CloudList][] {
  return [...lists].sort(
    ([firstId, first], [secondId, second]) =>
      first.order - second.order || firstId.localeCompare(secondId),
  );
}

/**
 * The lists of the cloud document, with each video's details taken from wherever this device
 * has them; videos it has no details for wait for them in `videosAwaitingDetails`.
 */
function savedVideoLibraryFromLists(
  lists: ReadonlyMap<string, CloudList>,
  localLibrary: SavedVideoLibrary,
): SavedVideoLibrary {
  const detailsByVideoId = new Map<string, SavedVideo>(
    localLibrary.lists.flatMap((list) => list.videos.map((video) => [video.videoId, video])),
  );

  return {
    lists: sortLists(lists).map(([listId, list]): SavedVideoList => {
      const videos: SavedVideo[] = [];
      const videosAwaitingDetails: SavedVideoReference[] = [];

      for (const [videoId, savedAt] of Object.entries(list.savedAtByVideoId)) {
        const details = detailsByVideoId.get(videoId);

        if (details) {
          videos.push({ ...details, savedAt });
        } else {
          videosAwaitingDetails.push({ videoId, savedAt });
        }
      }

      videos.sort((first, second) => second.savedAt - first.savedAt);
      return { id: listId, name: list.name, videos, videosAwaitingDetails };
    }),
  };
}

/**
 * The first sync of a device that already had lists: lists with the same id or the same name
 * (in any case) become one holding the videos of both, keeping the earlier save time. Lists
 * only this device had come after the cloud's.
 */
export function mergeLists(
  localLists: ReadonlyMap<string, CloudList>,
  cloudLists: ReadonlyMap<string, CloudList>,
): Map<string, CloudList> {
  const merged = new Map(cloudLists);
  const cloudIdByName = new Map(
    [...cloudLists].map(([listId, list]) => [list.name.trim().toLocaleLowerCase(), listId]),
  );
  let nextOrder = Math.max(-1, ...[...cloudLists.values()].map((list) => list.order)) + 1;

  for (const [localId, localList] of sortLists(localLists)) {
    const matchingId = cloudLists.has(localId)
      ? localId
      : cloudIdByName.get(localList.name.trim().toLocaleLowerCase());
    const cloudList = matchingId ? merged.get(matchingId) : undefined;

    if (matchingId && cloudList) {
      const savedAtByVideoId = { ...localList.savedAtByVideoId };

      for (const [videoId, savedAt] of Object.entries(cloudList.savedAtByVideoId)) {
        savedAtByVideoId[videoId] = Math.min(savedAt, savedAtByVideoId[videoId] ?? savedAt);
      }

      merged.set(matchingId, { ...cloudList, savedAtByVideoId });
    } else {
      merged.set(localId, { ...localList, order: nextOrder });
      nextOrder += 1;
    }
  }

  return merged;
}
