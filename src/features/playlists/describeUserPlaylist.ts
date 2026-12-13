import { formatVideoCount } from '@/features/videos/components/SaveTargetOption';

import type { UserPlaylist } from './userPlaylist';

/** "12 videos", or "12 videos · private" when not everyone can see the playlist. */
export function describeUserPlaylist(playlist: UserPlaylist): string {
  const videoCount = formatVideoCount(playlist.itemCount);

  return playlist.privacyStatus === 'public'
    ? videoCount
    : `${videoCount} · ${playlist.privacyStatus}`;
}
