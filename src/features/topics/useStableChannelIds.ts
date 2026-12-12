import { useMemo } from 'react';

/**
 * The same array for as long as the same channels are asked for, in any order, so a parent
 * that rebuilds or re-sorts the list doesn't make the feeds load again.
 */
export function useStableChannelIds(channelIds: readonly string[]): readonly string[] {
  const channelIdsKey = [...channelIds].sort().join(',');
  // The key captures the content, so the array only changes when the channels do.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => channelIds, [channelIdsKey]);
}
