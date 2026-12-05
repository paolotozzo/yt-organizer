import type { CurrentVideoDetails } from '@/features/videos/currentVideoDetailsApi';
import { isApiDataDueForRefresh, isApiDataExpired } from '@/features/youtube/apiDataRetention';

import type {
  SavedVideo,
  SavedVideoLibrary,
  SavedVideoList,
  SavedVideoReference,
} from './savedVideoLists';

/**
 * How saved lists follow YouTube's 30-day limit on stored API data (see apiDataRetention.ts):
 * details older than 25 days are fetched again, details that reach 30 days without a refresh
 * are dropped while the person's own choice (the video and when they saved it) is kept.
 */

/** Videos whose details should be fetched again: old ones and those waiting for details. */
export function findSavedVideoIdsToRefresh(library: SavedVideoLibrary, now: number): string[] {
  const videoIds = new Set<string>();

  for (const list of library.lists) {
    list.videos
      .filter((video) => isApiDataDueForRefresh(video.fetchedAt, now))
      .forEach((video) => videoIds.add(video.videoId));
    list.videosAwaitingDetails.forEach((reference) => videoIds.add(reference.videoId));
  }

  return [...videoIds];
}

/**
 * Applies a refresh of `requestedVideoIds`: those YouTube described get its current details,
 * and those it left out, which are private or deleted, leave every list.
 */
export function applyRefreshedSavedVideos(
  library: SavedVideoLibrary,
  currentDetailsByVideoId: ReadonlyMap<string, CurrentVideoDetails>,
  requestedVideoIds: readonly string[],
  now: number,
): SavedVideoLibrary {
  const requested = new Set(requestedVideoIds);
  const toSavedVideo = (reference: SavedVideoReference): SavedVideo[] => {
    const details = currentDetailsByVideoId.get(reference.videoId);
    return details ? [buildSavedVideo(details, reference.savedAt, now)] : [];
  };

  return mapLists(library, (list) => {
    const refreshedVideos = list.videos.flatMap((video) =>
      requested.has(video.videoId) ? toSavedVideo(video) : [video],
    );
    const restoredVideos = list.videosAwaitingDetails
      .filter((reference) => requested.has(reference.videoId))
      .flatMap(toSavedVideo);

    return {
      ...list,
      videos: sortBySavedAtNewestFirst([...refreshedVideos, ...restoredVideos]),
      videosAwaitingDetails: list.videosAwaitingDetails.filter(
        (reference) => !requested.has(reference.videoId),
      ),
    };
  });
}

/** Drops details older than 30 days, keeping each such video as a reference to refresh later. */
export function expireSavedVideoDetails(
  library: SavedVideoLibrary,
  now: number,
): SavedVideoLibrary {
  const hasExpiredDetails = library.lists.some((list) =>
    list.videos.some((video) => isApiDataExpired(video.fetchedAt, now)),
  );

  if (!hasExpiredDetails) {
    return library;
  }

  return mapLists(library, (list) => {
    const expiredVideos = list.videos.filter((video) => isApiDataExpired(video.fetchedAt, now));

    return {
      ...list,
      videos: list.videos.filter((video) => !isApiDataExpired(video.fetchedAt, now)),
      videosAwaitingDetails: [
        ...list.videosAwaitingDetails,
        ...expiredVideos.map(({ videoId, savedAt }) => ({ videoId, savedAt })),
      ],
    };
  });
}

/**
 * Builds the stored video from YouTube's current details, without the long description,
 * which every list would otherwise store again (the player fetches it when needed).
 */
export function buildSavedVideo(
  details: CurrentVideoDetails,
  savedAt: number,
  fetchedAt: number,
): SavedVideo {
  const {
    description: _description,
    isDescriptionTruncated: _isDescriptionTruncated,
    ...listedDetails
  } = details;

  return { ...listedDetails, savedAt, fetchedAt };
}

function mapLists(
  library: SavedVideoLibrary,
  update: (list: SavedVideoList) => SavedVideoList,
): SavedVideoLibrary {
  return { lists: library.lists.map(update) };
}

function sortBySavedAtNewestFirst(videos: SavedVideo[]): SavedVideo[] {
  return [...videos].sort((first, second) => second.savedAt - first.savedAt);
}
