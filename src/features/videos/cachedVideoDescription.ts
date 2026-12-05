import type { ChannelVideo, VideosPage } from './channelVideo';

/**
 * Descriptions kept in the on-device cache are cut to this many characters. Lists only show
 * the first lines, and full descriptions of 15 videos for each of hundreds of channels used to
 * fill Android's storage limit. The player fetches the full text when it needs it.
 */
export const CACHED_DESCRIPTION_MAX_LENGTH = 300;

/** The video as it should be cached: the description shortened and marked when too long. */
export function shortenDescriptionForCache<Video extends ChannelVideo>(video: Video): Video {
  const { description } = video;

  if (description === undefined || description.length <= CACHED_DESCRIPTION_MAX_LENGTH) {
    return video;
  }

  return {
    ...video,
    description: cutWithoutSplittingCharacters(description, CACHED_DESCRIPTION_MAX_LENGTH),
    isDescriptionTruncated: true,
  };
}

export function shortenDescriptionsForCache<Video extends ChannelVideo>(videos: Video[]): Video[] {
  return videos.map(shortenDescriptionForCache);
}

export function shortenPageDescriptionsForCache<Video extends ChannelVideo>(
  page: VideosPage<Video>,
): VideosPage<Video> {
  return { ...page, videos: shortenDescriptionsForCache(page.videos) };
}

/** The first `maxLength` UTF-16 units, one fewer when the cut would split an emoji in two. */
function cutWithoutSplittingCharacters(text: string, maxLength: number): string {
  const lastKeptCode = text.charCodeAt(maxLength - 1);
  const isHighSurrogate = lastKeptCode >= 0xd800 && lastKeptCode <= 0xdbff;

  return text.slice(0, isHighSurrogate ? maxLength - 1 : maxLength);
}
