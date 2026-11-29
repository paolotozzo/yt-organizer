/** A public playlist made by a channel, as its Playlists tab lists it. */
export type ChannelPlaylist = {
  playlistId: string;
  title: string;
  itemCount: number;
  thumbnailUrl: string | null;
};

/** Checks data read back from the cache before trusting it as a list of channel playlists. */
export function isChannelPlaylistList(value: unknown): value is ChannelPlaylist[] {
  return Array.isArray(value) && value.every(isChannelPlaylist);
}

function isChannelPlaylist(value: unknown): value is ChannelPlaylist {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    typeof candidate.playlistId === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.itemCount === 'number' &&
    (candidate.thumbnailUrl === null || typeof candidate.thumbnailUrl === 'string')
  );
}
