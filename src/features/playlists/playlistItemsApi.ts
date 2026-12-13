import {
  deleteYoutubeResource,
  fetchYoutubeResource,
  insertYoutubeResource,
  YoutubeApiError,
} from '@/features/youtube/youtubeApiClient';

import type { PlaylistItemReference } from './playlistContents';

/** The largest page size playlistItems.list allows. */
const MAX_RESULTS_PER_PAGE = 50;

/**
 * How far into a playlist its videos are listed (10 pages = 500 videos, 10 quota units). A video
 * further down shows as not saved, but is still found before it would be added twice.
 */
const MAX_PAGE_COUNT = 10;

type PlaylistItemResource = {
  id?: string;
  contentDetails?: { videoId?: string };
};

type PlaylistItemListResponse = {
  items?: PlaylistItemResource[];
  nextPageToken?: string;
};

/** The videos in a playlist, with the item id needed to take each out. One quota unit per 50. */
export async function fetchPlaylistContents(
  accessToken: string,
  playlistId: string,
): Promise<PlaylistItemReference[]> {
  const references: PlaylistItemReference[] = [];
  let pageToken: string | undefined;
  let pageCount = 0;

  do {
    const page = await fetchPlaylistItems(accessToken, {
      playlistId,
      ...(pageToken ? { pageToken } : {}),
    });

    references.push(...toReferences(page));
    pageToken = page.nextPageToken;
    pageCount += 1;
  } while (pageToken && pageCount < MAX_PAGE_COUNT);

  return references;
}

/**
 * Where the video is in the playlist right now, however it got there (this app, another session,
 * or YouTube itself); empty when it isn't. Costs one quota unit, against 50 for adding it again.
 */
export async function findVideoInPlaylist(
  accessToken: string,
  playlistId: string,
  videoId: string,
): Promise<PlaylistItemReference[]> {
  return toReferences(await fetchPlaylistItems(accessToken, { playlistId, videoId }));
}

/** Appends the video to the end of the playlist. Costs 50 quota units. */
export async function addVideoToPlaylist(
  accessToken: string,
  playlistId: string,
  videoId: string,
): Promise<PlaylistItemReference> {
  const item = await insertYoutubeResource<{ id: string }>(
    accessToken,
    'playlistItems',
    { part: 'snippet' },
    { snippet: { playlistId, resourceId: { kind: 'youtube#video', videoId } } },
  );
  return { itemId: item.id, videoId };
}

/** Takes one item out of its playlist. Costs 50 quota units. An item already gone is fine. */
export async function removePlaylistItem(accessToken: string, itemId: string): Promise<void> {
  try {
    await deleteYoutubeResource(accessToken, 'playlistItems', itemId);
  } catch (error) {
    if (!(error instanceof YoutubeApiError && error.reason === 'playlistItemNotFound')) {
      throw error;
    }
  }
}

function fetchPlaylistItems(
  accessToken: string,
  queryParameters: Record<string, string>,
): Promise<PlaylistItemListResponse> {
  return fetchYoutubeResource<PlaylistItemListResponse>(accessToken, 'playlistItems', {
    part: 'contentDetails',
    maxResults: String(MAX_RESULTS_PER_PAGE),
    ...queryParameters,
  });
}

function toReferences({ items = [] }: PlaylistItemListResponse): PlaylistItemReference[] {
  return items.flatMap(({ id, contentDetails }) =>
    id && contentDetails?.videoId ? [{ itemId: id, videoId: contentDetails.videoId }] : [],
  );
}
