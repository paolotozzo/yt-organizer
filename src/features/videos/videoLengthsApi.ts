import { fetchYoutubeResource } from '@/features/youtube/youtubeApiClient';

import { parseIsoDuration } from './videoFormatting';
import {
  EMBED_SIZE_MAX_WIDTH,
  parseIsVerticalOrSquare,
  type YoutubePlayerPart,
} from './videoShape';

/** videos.list accepts up to 50 ids per call, and each call costs 1 quota unit. */
export const VIDEO_IDS_PER_REQUEST = 50;

/**
 * What the free RSS feeds leave out about a video: its length and shape, which tell a Short
 * apart, and its Made for Kids status, which decides how the player may embed it.
 */
export type VideoLengthAndShape = {
  /**
   * Null when the video has no fixed length (a live stream or premiere) or YouTube no longer
   * returns it (deleted or private).
   */
  durationSeconds: number | null;
  /** Null when YouTube didn't return the embed size. */
  isVerticalOrSquare: boolean | null;
  /** Null when YouTube didn't return the video's status. */
  isMadeForKids: boolean | null;
};

const UNKNOWN_LENGTH_AND_SHAPE: VideoLengthAndShape = {
  durationSeconds: null,
  isVerticalOrSquare: null,
  isMadeForKids: null,
};

type VideoLengthListResponse = {
  items?: {
    id?: string;
    contentDetails?: { duration?: string };
    player?: YoutubePlayerPart;
    status?: { madeForKids?: boolean };
  }[];
};

/**
 * Each video's length, whether it is vertical and whether it is Made for Kids, asked from
 * YouTube 50 videos (1 quota unit, whatever parts are asked for) at a time. Every requested video gets an entry, so one YouTube doesn't return isn't asked
 * for again.
 */
export async function fetchVideoLengthsAndShapes(
  accessToken: string,
  videoIds: readonly string[],
): Promise<Map<string, VideoLengthAndShape>> {
  const lengthsByVideoId = new Map<string, VideoLengthAndShape>();

  for (const batch of splitIntoBatches(videoIds, VIDEO_IDS_PER_REQUEST)) {
    const response = await fetchYoutubeResource<VideoLengthListResponse>(accessToken, 'videos', {
      part: 'contentDetails,player,status',
      id: batch.join(','),
      maxResults: String(batch.length),
      maxWidth: String(EMBED_SIZE_MAX_WIDTH),
    });
    const returnedLengths = new Map(
      (response.items ?? []).map((item): [string, VideoLengthAndShape] => [
        item.id ?? '',
        {
          durationSeconds: parseIsoDuration(item.contentDetails?.duration ?? ''),
          isVerticalOrSquare: parseIsVerticalOrSquare(item.player),
          isMadeForKids: item.status?.madeForKids ?? null,
        },
      ]),
    );

    for (const videoId of batch) {
      lengthsByVideoId.set(videoId, returnedLengths.get(videoId) ?? UNKNOWN_LENGTH_AND_SHAPE);
    }
  }

  return lengthsByVideoId;
}

function splitIntoBatches<Item>(items: readonly Item[], batchSize: number): Item[][] {
  const batches: Item[][] = [];

  for (let start = 0; start < items.length; start += batchSize) {
    batches.push(items.slice(start, start + batchSize));
  }

  return batches;
}
