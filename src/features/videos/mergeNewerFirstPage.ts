import type { ChannelVideo, VideosPage } from './channelVideo';

/**
 * Puts a newer first page on top of the pages already loaded, so someone coming back to a long
 * list keeps their place in it. Videos gone from the newer page are dropped; those after the
 * last video both have in common stay. With nothing in common, only the newer page is kept,
 * since videos between the two would be missing.
 */
export function mergeNewerFirstPage<Video extends ChannelVideo>(
  loadedPages: VideosPage<Video>,
  newerPage: VideosPage<Video>,
): VideosPage<Video> {
  const newerVideoIds = new Set(newerPage.videos.map((video) => video.videoId));
  const lastCommonIndex = loadedPages.videos.findLastIndex((video) =>
    newerVideoIds.has(video.videoId),
  );
  const olderVideos = loadedPages.videos.slice(lastCommonIndex + 1);

  if (lastCommonIndex === -1 || olderVideos.length === 0) {
    return newerPage;
  }

  return {
    videos: [...newerPage.videos, ...olderVideos],
    nextPageToken: loadedPages.nextPageToken,
    olderPagesFetchedAt: loadedPages.olderPagesFetchedAt,
  };
}
