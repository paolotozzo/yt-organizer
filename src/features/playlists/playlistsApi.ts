import { fetchYoutubeResource } from '@/features/youtube/youtubeApiClient';

import type { ChannelPlaylist } from './channelPlaylist';
import type { UserPlaylist } from './userPlaylist';
import { i18n } from '@/i18n/i18n';

/** The largest page size playlists.list allows. */
const MAX_RESULTS_PER_PAGE = 50;

/** Stops a misbehaving API from paginating forever (20 pages = 1,000 playlists). */
const MAX_PAGE_COUNT = 20;

type PlaylistResource = {
  id?: string;
  snippet?: {
    title?: string;
    thumbnails?: { medium?: { url?: string }; high?: { url?: string }; default?: { url?: string } };
  };
  contentDetails?: { itemCount?: number };
  status?: { privacyStatus?: string };
};

type PlaylistListResponse = {
  items?: PlaylistResource[];
  nextPageToken?: string;
};

/**
 * Every playlist the signed-in user owns, in YouTube's order (newest first). Watch later is
 * not among them: YouTube stopped exposing it to apps. Costs one quota unit per 50 playlists.
 */
export async function fetchAllUserPlaylists(accessToken: string): Promise<UserPlaylist[]> {
  const resources = await fetchAllPlaylistResources(accessToken, {
    part: 'snippet,contentDetails,status',
    mine: 'true',
  });

  return resources.map(toUserPlaylist).filter((playlist) => playlist !== null);
}

/**
 * The public playlists a channel made, in YouTube's order (newest first). Podcasts are
 * among them, though YouTube doesn't tell apps which ones. One quota unit per 50 playlists.
 */
export async function fetchAllChannelPlaylists(
  accessToken: string,
  channelId: string,
): Promise<ChannelPlaylist[]> {
  const resources = await fetchAllPlaylistResources(accessToken, {
    part: 'snippet,contentDetails',
    channelId,
  });

  return resources.map(toChannelPlaylist).filter((playlist) => playlist !== null);
}

async function fetchAllPlaylistResources(
  accessToken: string,
  queryParameters: Record<string, string>,
): Promise<PlaylistResource[]> {
  const resources: PlaylistResource[] = [];
  let pageToken: string | undefined;
  let pageCount = 0;

  do {
    const page = await fetchYoutubeResource<PlaylistListResponse>(accessToken, 'playlists', {
      ...queryParameters,
      maxResults: String(MAX_RESULTS_PER_PAGE),
      ...(pageToken ? { pageToken } : {}),
    });

    resources.push(...(page.items ?? []));
    pageToken = page.nextPageToken;
    pageCount += 1;
  } while (pageToken && pageCount < MAX_PAGE_COUNT);

  return resources;
}

function toUserPlaylist(resource: PlaylistResource): UserPlaylist | null {
  if (!resource.id) {
    return null;
  }

  return {
    playlistId: resource.id,
    title: resource.snippet?.title || i18n.t('common.untitledPlaylist'),
    itemCount: resource.contentDetails?.itemCount ?? 0,
    thumbnailUrl: pickCoverUrl(resource),
    privacyStatus: toPrivacyStatus(resource.status?.privacyStatus),
  };
}

function toChannelPlaylist(resource: PlaylistResource): ChannelPlaylist | null {
  if (!resource.id) {
    return null;
  }

  return {
    playlistId: resource.id,
    title: resource.snippet?.title || i18n.t('common.untitledPlaylist'),
    itemCount: resource.contentDetails?.itemCount ?? 0,
    thumbnailUrl: pickCoverUrl(resource),
  };
}

/** The playlist's cover. An empty playlist has none: YouTube sends a gray placeholder for it. */
function pickCoverUrl({ snippet, contentDetails }: PlaylistResource): string | null {
  if (!contentDetails?.itemCount) {
    return null;
  }

  const thumbnails = snippet?.thumbnails;
  return thumbnails?.medium?.url ?? thumbnails?.high?.url ?? thumbnails?.default?.url ?? null;
}

function toPrivacyStatus(privacyStatus: string | undefined): UserPlaylist['privacyStatus'] {
  return privacyStatus === 'public' || privacyStatus === 'unlisted' ? privacyStatus : 'private';
}
