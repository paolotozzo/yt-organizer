/**
 * A channel's uploads live in a playlist whose id is the channel id with "UC" replaced by
 * "UU". Reading it is far cheaper than search.list (1 quota unit instead of 100).
 */
export function getUploadsPlaylistId(channelId: string): string | null {
  return toChannelPlaylistId(channelId, 'UU');
}

/**
 * The channel's uploads other than Shorts and live streams, newest first: "UULF" in place of
 * "UC". YouTube doesn't document these playlists, so callers must cope with them failing.
 */
export function getLongVideosPlaylistId(channelId: string): string | null {
  return toChannelPlaylistId(channelId, 'UULF');
}

/** The channel's Shorts, newest first: "UUSH" in place of "UC". Not documented either. */
export function getShortsPlaylistId(channelId: string): string | null {
  return toChannelPlaylistId(channelId, 'UUSH');
}

function toChannelPlaylistId(channelId: string, prefix: string): string | null {
  return channelId.startsWith('UC') ? `${prefix}${channelId.slice(2)}` : null;
}
