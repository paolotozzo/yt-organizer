import type { FeedAnswer } from './rssFeedClient';

/**
 * For test builds only: the share of feed requests, from 0 to 1, that fail without being sent.
 * YouTube's feeds fail for hours at a time and then work for days, so this is how a build shows
 * what the app does then. Never set it for a store build.
 */
const troubleShare = Number(process.env.EXPO_PUBLIC_SIMULATE_FEED_TROUBLE ?? 0) || 0;

const SIMULATED_TROUBLES: readonly FeedAnswer[] = [
  { kind: 'busy', retryAfterMilliseconds: null },
  { kind: 'missing' },
  { kind: 'unreachable' },
];

/** The answer a request should pretend to get, or null to really send it. */
export function pickSimulatedTrouble(): FeedAnswer | null {
  if (Math.random() >= troubleShare) {
    return null;
  }

  return SIMULATED_TROUBLES[Math.floor(Math.random() * SIMULATED_TROUBLES.length)];
}
