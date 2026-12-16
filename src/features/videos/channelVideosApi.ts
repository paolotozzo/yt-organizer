import { fetchYoutubeResource, YoutubeApiError } from '@/features/youtube/youtubeApiClient';
import { getUploadsPlaylistId } from '@/features/youtube/uploadsPlaylist';
import { parseYoutubeCount } from '@/features/youtube/youtubeCount';

import type { ChannelVideosPage, PlaylistVideo, PlaylistVideosPage } from './channelVideo';
import { parseIsoDuration } from './videoFormatting';
import {
  EMBED_SIZE_MAX_WIDTH,
  parseIsVerticalOrSquare,
  type YoutubePlayerPart,
} from './videoShape';
import { i18n } from '@/i18n/i18n';

/**
 * Videos per page, the most YouTube allows. Each page costs 2 quota units whatever its size: one
 * for the playlist, one for details.
 */
const VIDEOS_PER_PAGE = 50;

type YoutubeThumbnail = { url?: string };
type YoutubeThumbnails = {
  medium?: YoutubeThumbnail;
  high?: YoutubeThumbnail;
  standard?: YoutubeThumbnail;
  maxres?: YoutubeThumbnail;
  default?: YoutubeThumbnail;
};

type PlaylistItemListResponse = {
  items?: { contentDetails?: { videoId?: string } }[];
  nextPageToken?: string;
};

type VideoResource = {
  id?: string;
  snippet?: {
    title?: string;
    channelId?: string;
    channelTitle?: string;
    publishedAt?: string;
    description?: string;
    liveBroadcastContent?: string;
    thumbnails?: YoutubeThumbnails;
  };
  contentDetails?: { duration?: string };
  statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
  status?: { embeddable?: boolean; madeForKids?: boolean };
  player?: YoutubePlayerPart;
};

type VideoListResponse = { items?: VideoResource[] };

/** One page of the channel's uploads, newest first. */
export async function fetchChannelVideosPage(
  accessToken: string,
  channelId: string,
  pageToken: string | null,
): Promise<ChannelVideosPage> {
  const uploadsPlaylistId = getUploadsPlaylistId(channelId);

  if (!uploadsPlaylistId) {
    return { videos: [], nextPageToken: null };
  }

  return fetchPlaylistVideosPage(accessToken, uploadsPlaylistId, pageToken);
}

/**
 * One page of a playlist, in its order: the ids come from the playlist, then videos.list adds
 * duration, counts, description, live status, uploader, shape, whether the video can be
 * embedded and whether it is Made for Kids, for the whole page at once.
 */
export async function fetchPlaylistVideosPage(
  accessToken: string,
  playlistId: string,
  pageToken: string | null,
): Promise<PlaylistVideosPage> {
  const playlistPage = await fetchPlaylistItemsPage(accessToken, playlistId, pageToken);
  const videoIds = (playlistPage.items ?? [])
    .map((item) => item.contentDetails?.videoId)
    .filter((videoId): videoId is string => Boolean(videoId));

  return {
    videos: await fetchVideoDetails(accessToken, videoIds),
    nextPageToken: playlistPage.nextPageToken ?? null,
  };
}

async function fetchPlaylistItemsPage(
  accessToken: string,
  playlistId: string,
  pageToken: string | null,
): Promise<PlaylistItemListResponse> {
  try {
    return await fetchYoutubeResource<PlaylistItemListResponse>(accessToken, 'playlistItems', {
      part: 'contentDetails',
      playlistId,
      maxResults: String(VIDEOS_PER_PAGE),
      ...(pageToken ? { pageToken } : {}),
    });
  } catch (error) {
    // A channel that never uploaded has no uploads playlist; a deleted playlist is gone too.
    // Now and then YouTube answers a channel full of uploads with nothing, so an empty first
    // page is never cached (see usePagedVideos).
    if (error instanceof YoutubeApiError && error.httpStatus === 404) {
      return {};
    }

    throw error;
  }
}

/**
 * The details of up to 50 videos in one videos.list call (1 quota unit), in the order asked.
 * Private and deleted videos are left out.
 */
export async function fetchVideoDetails(
  accessToken: string,
  videoIds: string[],
): Promise<PlaylistVideo[]> {
  if (videoIds.length === 0) {
    return [];
  }

  const response = await fetchYoutubeResource<VideoListResponse>(accessToken, 'videos', {
    // videos.list costs 1 unit whatever parts are asked for, so `status` and `player` (whose
    // embed size tells a vertical Short apart) come for free.
    part: 'snippet,contentDetails,statistics,status,player',
    id: videoIds.join(','),
    maxResults: String(videoIds.length),
    maxWidth: String(EMBED_SIZE_MAX_WIDTH),
  });
  const videosById = new Map(
    (response.items ?? [])
      .map(toPlaylistVideo)
      .filter((video): video is PlaylistVideo => video !== null)
      .map((video) => [video.videoId, video]),
  );

  // videos.list doesn't promise to keep the requested order, and skips private or deleted
  // videos, so rebuild the playlist order from the ids.
  return videoIds
    .map((videoId) => videosById.get(videoId))
    .filter((video): video is PlaylistVideo => video !== undefined);
}

function toPlaylistVideo(resource: VideoResource): PlaylistVideo | null {
  const publishedAt = Date.parse(resource.snippet?.publishedAt ?? '');

  if (!resource.id || !resource.snippet?.channelId || Number.isNaN(publishedAt)) {
    return null;
  }

  return {
    videoId: resource.id,
    title: resource.snippet.title ?? i18n.t('common.untitledVideo'),
    channelId: resource.snippet.channelId,
    channelTitle: resource.snippet.channelTitle ?? '',
    thumbnailUrl: pickThumbnailUrl(resource.snippet.thumbnails),
    publishedAt,
    durationSeconds: parseIsoDuration(resource.contentDetails?.duration ?? ''),
    viewCount: parseYoutubeCount(resource.statistics?.viewCount),
    liveStatus: toLiveStatus(resource.snippet.liveBroadcastContent),
    description: resource.snippet.description ?? '',
    likeCount: parseYoutubeCount(resource.statistics?.likeCount),
    commentCount: parseYoutubeCount(resource.statistics?.commentCount),
    // Missing only if YouTube leaves the part out; assume embeddable and let the player say.
    isEmbeddable: resource.status?.embeddable ?? true,
    // Left out when YouTube leaves the part out, so the player looks it up before playing.
    ...(resource.status?.madeForKids === undefined
      ? {}
      : { isMadeForKids: resource.status.madeForKids }),
    isVerticalOrSquare: parseIsVerticalOrSquare(resource.player),
  };
}

/** "high" (480x360) is sharp enough for a full-width phone card and always present. */
function pickThumbnailUrl(thumbnails: YoutubeThumbnails | undefined): string | null {
  return (
    thumbnails?.high?.url ??
    thumbnails?.standard?.url ??
    thumbnails?.medium?.url ??
    thumbnails?.default?.url ??
    null
  );
}

function toLiveStatus(liveBroadcastContent: string | undefined): PlaylistVideo['liveStatus'] {
  if (liveBroadcastContent === 'live' || liveBroadcastContent === 'upcoming') {
    return liveBroadcastContent;
  }

  return 'none';
}
