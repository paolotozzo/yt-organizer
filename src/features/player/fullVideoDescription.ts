import type { ChannelVideo } from '@/features/videos/channelVideo';
import { fetchYoutubeResource } from '@/features/youtube/youtubeApiClient';

type VideoSnippetListResponse = {
  items?: { snippet?: { description?: string } }[];
};

/** Full descriptions fetched this session, by video id; they are never stored on the device. */
const fullDescriptionsByVideoId = new Map<string, string>();

export function getRememberedFullDescription(videoId: string): string | undefined {
  return fullDescriptionsByVideoId.get(videoId);
}

type DescriptionSources = {
  /** The channel's newest videos, see ChannelFeedStore. */
  getFeedNow: (
    channelId: string,
    areUsable: (videos: ChannelVideo[]) => boolean,
  ) => Promise<ChannelVideo[] | null>;
  getAccessToken: () => Promise<string>;
};

/**
 * The whole description of a video whose cached description was shortened. The channel's free
 * uploads feed is read first, which has the 15 newest videos; an older video costs one quota
 * unit through videos.list. Null when neither has the video.
 */
export async function fetchFullDescription(
  videoId: string,
  channelId: string,
  { getFeedNow, getAccessToken }: DescriptionSources,
): Promise<string | null> {
  const fullDescription =
    (await readDescriptionFromFeed(videoId, channelId, getFeedNow)) ??
    (await readDescriptionFromApi(videoId, getAccessToken));

  if (fullDescription !== null) {
    fullDescriptionsByVideoId.set(videoId, fullDescription);
  }

  return fullDescription;
}

/** Videos read from the device cache have shortened descriptions; those just fetched don't. */
async function readDescriptionFromFeed(
  videoId: string,
  channelId: string,
  getFeedNow: DescriptionSources['getFeedNow'],
): Promise<string | null> {
  const findVideo = (videos: readonly ChannelVideo[] | null) =>
    videos?.find((video) => video.videoId === videoId);
  const feedVideos = await getFeedNow(
    channelId,
    (videos) => !findVideo(videos)?.isDescriptionTruncated,
  );

  return findVideo(feedVideos)?.description ?? null;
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
