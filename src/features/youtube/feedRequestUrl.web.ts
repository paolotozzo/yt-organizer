import { buildVidbentoApiUrl } from '@/config/vidbentoApi';

/**
 * Browsers can't read YouTube's feeds (YouTube sends no CORS headers), so the web app reads them
 * through VidBento's feed cache (firebase/functions/src/uploadsFeedCache.ts). It answers with
 * YouTube's own feed, and keeps a good answer for a while so every user shares one copy.
 */
export function buildFeedRequestUrl(feedId: string): string {
  return buildVidbentoApiUrl(`/feed?id=${encodeURIComponent(feedId)}`);
}
