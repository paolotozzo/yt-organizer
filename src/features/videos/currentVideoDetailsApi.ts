import { fetchYoutubeResource } from '@/features/youtube/youtubeApiClient';
import { splitIntoBatches } from '@/utils/splitIntoBatches';

import type { PlaylistVideo } from './channelVideo';
import { fetchVideoDetails } from './channelVideosApi';
import { VIDEO_IDS_PER_REQUEST } from './videoLengthsApi';

/** A video as YouTube describes it now, with its channel's current avatar. */
export type CurrentVideoDetails = PlaylistVideo & { channelThumbnailUrl: string | null };

type ChannelSnippetListResponse = {
  items?: {
    id?: string;
    snippet?: { thumbnails?: { default?: { url?: string }; medium?: { url?: string } } };
  }[];
};

/**
 * What YouTube says now about the given videos and their channels, for refreshing stored
 * copies: one videos.list and one channels.list call (1 quota unit each) per 50. A video
 * missing from the result is private or deleted. Rejects when YouTube can't be reached, so a
 * failed refresh is never taken for deleted videos.
 */
export async function fetchCurrentVideoDetails(
  getAccessToken: () => Promise<string>,
  videoIds: readonly string[],
): Promise<Map<string, CurrentVideoDetails>> {
  const accessToken = await getAccessToken();
  const videos: PlaylistVideo[] = [];

  for (const batch of splitIntoBatches(videoIds, VIDEO_IDS_PER_REQUEST)) {
    videos.push(...(await fetchVideoDetails(accessToken, batch)));
  }

  const channelIds = [...new Set(videos.map((video) => video.channelId))];
  const thumbnailsByChannelId = await fetchChannelThumbnails(accessToken, channelIds);

  return new Map(
    videos.map((video) => [
      video.videoId,
      { ...video, channelThumbnailUrl: thumbnailsByChannelId.get(video.channelId) ?? null },
    ]),
  );
}

async function fetchChannelThumbnails(
  accessToken: string,
  channelIds: readonly string[],
): Promise<Map<string, string | null>> {
  const thumbnailsByChannelId = new Map<string, string | null>();

  for (const batch of splitIntoBatches(channelIds, VIDEO_IDS_PER_REQUEST)) {
    const response = await fetchYoutubeResource<ChannelSnippetListResponse>(
      accessToken,
      'channels',
      { part: 'snippet', id: batch.join(','), maxResults: String(batch.length) },
    );

    for (const channel of response.items ?? []) {
      const { thumbnails } = channel.snippet ?? {};

      if (channel.id) {
        thumbnailsByChannelId.set(
          channel.id,
          thumbnails?.medium?.url ?? thumbnails?.default?.url ?? null,
        );
      }
    }
  }

  return thumbnailsByChannelId;
}
