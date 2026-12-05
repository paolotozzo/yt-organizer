import { isChannelVideo } from '@/features/videos/channelVideo';

import {
  createEmptySavedVideoLibrary,
  type SavedVideo,
  type SavedVideoLibrary,
  type SavedVideoList,
  type SavedVideoReference,
} from './savedVideoLists';

/**
 * Bump when the stored shape changes, and migrate older versions in the parser below.
 * Version 2 added `fetchedAt` to each video and `videosAwaitingDetails` to each list.
 */
export const SAVED_VIDEO_LIBRARY_SCHEMA_VERSION = 2;

/** Versions the parser can still read and bring up to date. */
const READABLE_SCHEMA_VERSIONS: readonly unknown[] = [1, SAVED_VIDEO_LIBRARY_SCHEMA_VERSION];

type StoredSavedVideoLibrary = {
  schemaVersion: typeof SAVED_VIDEO_LIBRARY_SCHEMA_VERSION;
  library: SavedVideoLibrary;
};

export function serializeSavedVideoLibrary(library: SavedVideoLibrary): string {
  const storedLibrary: StoredSavedVideoLibrary = {
    schemaVersion: SAVED_VIDEO_LIBRARY_SCHEMA_VERSION,
    library,
  };

  return JSON.stringify(storedLibrary);
}

/**
 * Reads a stored library defensively: malformed lists and videos are dropped instead of
 * crashing the app, and list ids and the videos in each list stay unique. Videos stored by
 * version 1, which didn't record when their details were fetched, count as fetched when they
 * were saved, so the oldest are refreshed first.
 */
export function parseStoredSavedVideoLibrary(serializedLibrary: string | null): SavedVideoLibrary {
  if (!serializedLibrary) {
    return createEmptySavedVideoLibrary();
  }

  try {
    const storedValue: unknown = JSON.parse(serializedLibrary);

    if (
      !isRecord(storedValue) ||
      !READABLE_SCHEMA_VERSIONS.includes(storedValue.schemaVersion) ||
      !isRecord(storedValue.library) ||
      !Array.isArray(storedValue.library.lists)
    ) {
      return createEmptySavedVideoLibrary();
    }

    return { lists: parseLists(storedValue.library.lists) };
  } catch {
    return createEmptySavedVideoLibrary();
  }
}

function parseLists(values: unknown[]): SavedVideoList[] {
  const listIds = new Set<string>();
  const lists: SavedVideoList[] = [];

  for (const value of values) {
    if (
      !isRecord(value) ||
      typeof value.id !== 'string' ||
      typeof value.name !== 'string' ||
      !Array.isArray(value.videos) ||
      listIds.has(value.id)
    ) {
      continue;
    }

    listIds.add(value.id);
    const videos = parseVideos(value.videos);
    const shownVideoIds = new Set(videos.map((video) => video.videoId));
    const videosAwaitingDetails = parseReferences(value.videosAwaitingDetails).filter(
      (reference) => !shownVideoIds.has(reference.videoId),
    );
    lists.push({ id: value.id, name: value.name, videos, videosAwaitingDetails });
  }

  return lists;
}

function parseVideos(values: unknown[]): SavedVideo[] {
  const videoIds = new Set<string>();

  return values.filter(isStoredSavedVideo).flatMap((value) => {
    if (videoIds.has(value.videoId)) {
      return [];
    }

    videoIds.add(value.videoId);
    const fetchedAt = typeof value.fetchedAt === 'number' ? value.fetchedAt : value.savedAt;
    return [{ ...value, fetchedAt }];
  });
}

function parseReferences(value: unknown): SavedVideoReference[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const videoIds = new Set<string>();

  return value.flatMap((candidate): SavedVideoReference[] => {
    if (
      !isRecord(candidate) ||
      typeof candidate.videoId !== 'string' ||
      typeof candidate.savedAt !== 'number' ||
      videoIds.has(candidate.videoId)
    ) {
      return [];
    }

    videoIds.add(candidate.videoId);
    return [{ videoId: candidate.videoId, savedAt: candidate.savedAt }];
  });
}

/** A saved video as stored; `fetchedAt` is missing from those stored by version 1. */
type StoredSavedVideo = Omit<SavedVideo, 'fetchedAt'> & { fetchedAt?: unknown };

function isStoredSavedVideo(value: unknown): value is StoredSavedVideo {
  if (!isRecord(value) || !isChannelVideo(value)) {
    return false;
  }

  const candidate: Record<string, unknown> = value;

  return (
    typeof candidate.channelId === 'string' &&
    typeof candidate.channelTitle === 'string' &&
    (candidate.channelThumbnailUrl === null || typeof candidate.channelThumbnailUrl === 'string') &&
    typeof candidate.savedAt === 'number'
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
