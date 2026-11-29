import { fetchYoutubeResource } from '@/features/youtube/youtubeApiClient';

import { parseIsoDuration } from './videoFormatting';

/** videos.list accepts up to 50 ids per call, and each call costs 1 quota unit. */
export const VIDEO_IDS_PER_REQUEST = 50;

type VideoDurationListResponse = {
  items?: { id?: string; contentDetails?: { duration?: string } }[];
};

/**
 * Each video's length in seconds, asked from YouTube 50 videos (1 quota unit) at a time.
 * Null means the video has no fixed length (a live stream or premiere) or YouTube no longer
 * returns it (deleted or private), so it can't be planned.
 */
export async function fetchVideoDurations(
  accessToken: string,
  videoIds: readonly string[],
): Promise<Map<string, number | null>> {
  const durationsByVideoId = new Map<string, number | null>();

  for (const batch of splitIntoBatches(videoIds, VIDEO_IDS_PER_REQUEST)) {
    const response = await fetchYoutubeResource<VideoDurationListResponse>(accessToken, 'videos', {
      part: 'contentDetails',
      id: batch.join(','),
      maxResults: String(batch.length),
    });
    const returnedDurations = new Map(
      (response.items ?? []).map((item) => [
        item.id ?? '',
        parseIsoDuration(item.contentDetails?.duration ?? ''),
      ]),
    );

    for (const videoId of batch) {
      durationsByVideoId.set(videoId, returnedDurations.get(videoId) ?? null);
    }
  }

  return durationsByVideoId;
}

function splitIntoBatches<Item>(items: readonly Item[], batchSize: number): Item[][] {
  const batches: Item[][] = [];

  for (let start = 0; start < items.length; start += batchSize) {
    batches.push(items.slice(start, start + batchSize));
  }

  return batches;
}
