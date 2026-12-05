import { fetchVideosFromFeed } from '@/features/youtube/channelUploadsFeed';
import { fetchYoutubeResource } from '@/features/youtube/youtubeApiClient';

type VideoSnippetListResponse = {
  items?: { snippet?: { description?: string } }[];
};

/** Full descriptions fetched this session, by video id; they are never stored on the device. */
const fullDescriptionsByVideoId = new Map<string, string>();

export function getRememberedFullDescription(videoId: string): string | undefined {
  return fullDescriptionsByVideoId.get(videoId);
}

/**
 * The whole description of a video whose cached description was shortened. The channel's free
 * uploads feed is read first, which has the 15 newest videos; an older video costs one quota
 * unit through videos.list. Null when neither has the video.
 */
export async function fetchFullDescription(
  videoId: string,
  channelId: string,
  getAccessToken: () => Promise<string>,
): Promise<string | null> {
  const fullDescription =
    (await readDescriptionFromFeed(videoId, channelId)) ??
    (await readDescriptionFromApi(videoId, getAccessToken));

  if (fullDescription !== null) {
    fullDescriptionsByVideoId.set(videoId, fullDescription);
  }

  return fullDescription;
}

async function readDescriptionFromFeed(videoId: string, channelId: string): Promise<string | null> {
  try {
    const feedVideos = await fetchVideosFromFeed(channelId);
    return feedVideos.find((video) => video.videoId === videoId)?.description ?? null;
  } catch {
    // The feed isn't part of the official API and can fail; videos.list is asked instead.
    return null;
  }
}

async function readDescriptionFromApi(
  videoId: string,
  getAccessToken: () => Promise<string>,
): Promise<string | null> {
  const response = await fetchYoutubeResource<VideoSnippetListResponse>(
    await getAccessToken(),
    'videos',
    { part: 'snippet', id: videoId, maxResults: '1' },
  );

  return response.items?.[0]?.snippet?.description ?? null;
}
