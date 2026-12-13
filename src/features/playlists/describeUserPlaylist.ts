import { formatVideoCount } from '@/features/videos/components/SaveTargetOption';

import type { PlaylistMembershipStatus } from './usePlaylistMembership';
import type { UserPlaylist } from './userPlaylist';

/** "12 videos", or "12 videos · private" when not everyone can see the playlist. */
export function describeUserPlaylist(playlist: UserPlaylist): string {
  const videoCount = formatVideoCount(playlist.itemCount);

  return playlist.privacyStatus === 'public'
    ? videoCount
    : `${videoCount} · ${playlist.privacyStatus}`;
}

/** The same beside a checkbox, or that the app couldn't tell whether the box should be ticked. */
export function describePlaylistMembership(
  playlist: UserPlaylist,
  status: PlaylistMembershipStatus,
): string {
  return status === 'unknown' ? "Couldn't check, try again" : describeUserPlaylist(playlist);
}
