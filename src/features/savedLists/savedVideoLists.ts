import type { ChannelVideo } from '@/features/videos/channelVideo';
import { i18n } from '@/i18n/i18n';

/**
 * Pure functions for the user's own video lists, kept on the device. Saving to them is free
 * and instant, unlike YouTube playlists, which cost 50 quota units per video. Every function
 * returns a new library and never mutates its input, so they fit a reducer.
 */

/** What the person chose to keep: which video, and when. It isn't API data, so it never expires. */
export type SavedVideoReference = {
  videoId: string;
  /** When it was added to the list, in epoch milliseconds. */
  savedAt: number;
};

/** A video saved to a list, with enough of its channel to show it without asking YouTube. */
export type SavedVideo = ChannelVideo &
  SavedVideoReference & {
    channelId: string;
    channelTitle: string;
    channelThumbnailUrl: string | null;
    /**
     * When the details above were fetched from YouTube, in epoch milliseconds. They are
     * fetched again after 25 days and dropped after 30 (see apiDataRetention.ts).
     */
    fetchedAt: number;
  };

export type SavedVideoList = {
  id: string;
  name: string;
  /** Most recently saved first. A video appears at most once per list. */
  videos: SavedVideo[];
  /**
   * Videos whose details expired before they could be fetched again. They are hidden until
   * a refresh brings their details back, then return to their place in `videos`.
   */
  videosAwaitingDetails: SavedVideoReference[];
};

/** Lists in the order they were created. */
export type SavedVideoLibrary = {
  lists: SavedVideoList[];
};

export const MAX_LIST_NAME_LENGTH = 40;

/** How the list name field looks wherever a list is named. */
export const LIST_NAME_FIELD = {
  get placeholder() {
    return i18n.t('savedLists.nameField.placeholder');
  },
  get accessibilityLabel() {
    return i18n.t('savedLists.nameField.label');
  },
  maxLength: MAX_LIST_NAME_LENGTH,
} as const;

export type ListNameValidation =
  | { isValid: true; listName: string }
  | { isValid: false; problem: string };

export function createEmptySavedVideoLibrary(): SavedVideoLibrary {
  return { lists: [] };
}

export function findSavedVideoList(
  library: SavedVideoLibrary,
  listId: string,
): SavedVideoList | undefined {
  return library.lists.find((list) => list.id === listId);
}

/** Whether the list has the video, shown or waiting for its details to be fetched again. */
export function isVideoInList(list: SavedVideoList, videoId: string): boolean {
  return (
    list.videos.some((video) => video.videoId === videoId) ||
    list.videosAwaitingDetails.some((reference) => reference.videoId === videoId)
  );
}

/**
 * Trims the name and checks it is non-empty, short enough and not used by another list
 * (case-insensitively). Pass `listIdBeingRenamed` so a list can keep its own name.
 */
export function validateListName(
  library: SavedVideoLibrary,
  proposedName: string,
  listIdBeingRenamed?: string,
): ListNameValidation {
  const listName = proposedName.trim();

  if (listName.length === 0) {
    return { isValid: false, problem: i18n.t('savedLists.nameField.empty') };
  }

  if (listName.length > MAX_LIST_NAME_LENGTH) {
    return { isValid: false, problem: i18n.t('common.nameTooLong', { count: MAX_LIST_NAME_LENGTH }) };
  }

  const isNameTaken = library.lists.some(
    (list) =>
      list.id !== listIdBeingRenamed &&
      list.name.localeCompare(listName, undefined, { sensitivity: 'base' }) === 0,
  );

  if (isNameTaken) {
    return { isValid: false, problem: i18n.t('savedLists.nameField.taken', { name: listName }) };
  }

  return { isValid: true, listName };
}

/** Adds an empty list at the end. Expects an already validated name and a new id. */
export function createList(
  library: SavedVideoLibrary,
  { id, name }: { id: string; name: string },
): SavedVideoLibrary {
  if (findSavedVideoList(library, id)) {
    return library;
  }

  return { lists: [...library.lists, { id, name, videos: [], videosAwaitingDetails: [] }] };
}

export function renameList(
  library: SavedVideoLibrary,
  listId: string,
  name: string,
): SavedVideoLibrary {
  return updateList(library, listId, (list) => ({ ...list, name }));
}

export function deleteList(library: SavedVideoLibrary, listId: string): SavedVideoLibrary {
  return { lists: library.lists.filter((list) => list.id !== listId) };
}

/**
 * Puts the video at the top of the list, unless the list already shows it. Saving a video
 * that is waiting for its details brings it back with the details just given.
 */
export function addVideoToList(
  library: SavedVideoLibrary,
  listId: string,
  video: SavedVideo,
): SavedVideoLibrary {
  return updateList(library, listId, (list) =>
    list.videos.some((listedVideo) => listedVideo.videoId === video.videoId)
      ? list
      : {
          ...list,
          videos: [video, ...list.videos],
          videosAwaitingDetails: list.videosAwaitingDetails.filter(
            (reference) => reference.videoId !== video.videoId,
          ),
        },
  );
}

export function removeVideoFromList(
  library: SavedVideoLibrary,
  listId: string,
  videoId: string,
): SavedVideoLibrary {
  return updateList(library, listId, (list) =>
    isVideoInList(list, videoId)
      ? {
          ...list,
          videos: list.videos.filter((video) => video.videoId !== videoId),
          videosAwaitingDetails: list.videosAwaitingDetails.filter(
            (reference) => reference.videoId !== videoId,
          ),
        }
      : list,
  );
}

/** Applies `update` to one list, keeping the library unchanged when nothing changes. */
export function updateList(
  library: SavedVideoLibrary,
  listId: string,
  update: (list: SavedVideoList) => SavedVideoList,
): SavedVideoLibrary {
  let hasChanged = false;
  const lists = library.lists.map((list) => {
    if (list.id !== listId) {
      return list;
    }

    const updatedList = update(list);
    hasChanged = updatedList !== list;
    return updatedList;
  });

  return hasChanged ? { lists } : library;
}
