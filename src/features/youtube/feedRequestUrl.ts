import { buildUploadsFeedUrl } from './channelUploadsFeed';

/** Phones and TVs ask YouTube for a feed directly. */
export function buildFeedRequestUrl(feedId: string): string {
  return buildUploadsFeedUrl(feedId);
}
