import { resilientFetch, type ResilientFetchOptions } from '@/utils/resilientFetch';

import { connectivityMonitor } from './connectivityMonitor';

/**
 * `resilientFetch` that also tells the connectivity monitor how every try ended. All of the app's
 * own requests go through it, so the offline banner follows what they really experience.
 */
export function monitoredFetch(
  url: string,
  init?: RequestInit,
  options?: Omit<ResilientFetchOptions, 'onAttemptResult'>,
): Promise<Response> {
  return resilientFetch(url, init, {
    ...options,
    onAttemptResult: ({ outcome }) => connectivityMonitor.reportRequestOutcome(outcome),
  });
}
