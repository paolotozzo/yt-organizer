/** A video's place in a playlist. YouTube takes videos out by the item's id, not the video's. */
export type PlaylistItemReference = {
  itemId: string;
  videoId: string;
};

/** Checks data read back from the cache before trusting it as a playlist's contents. */
export function isPlaylistContents(value: unknown): value is PlaylistItemReference[] {
  return Array.isArray(value) && value.every(isPlaylistItemReference);
}

function isPlaylistItemReference(value: unknown): value is PlaylistItemReference {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as PlaylistItemReference).itemId === 'string' &&
    typeof (value as PlaylistItemReference).videoId === 'string'
  );
}
