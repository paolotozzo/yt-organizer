/** A playlist the signed-in user owns on YouTube. */
export type UserPlaylist = {
  playlistId: string;
  title: string;
  itemCount: number;
  /** The playlist's cover on YouTube; null while the playlist is empty. */
  thumbnailUrl: string | null;
  privacyStatus: 'public' | 'unlisted' | 'private';
};

/** Checks data read back from the cache before trusting it as a playlist list. */
export function isUserPlaylistList(value: unknown): value is UserPlaylist[] {
  return Array.isArray(value) && value.every(isUserPlaylist);
}

function isUserPlaylist(value: unknown): value is UserPlaylist {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    typeof candidate.playlistId === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.itemCount === 'number' &&
    // Also turns down lists cached before covers were kept, so they are fetched again.
    (candidate.thumbnailUrl === null || typeof candidate.thumbnailUrl === 'string') &&
    (candidate.privacyStatus === 'public' ||
      candidate.privacyStatus === 'unlisted' ||
      candidate.privacyStatus === 'private')
  );
}
