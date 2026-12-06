const HOUR = 60 * 60 * 1000;

/**
 * How long cached YouTube data is used before the app asks YouTube again. Pull to refresh
 * always fetches fresh data. Cached data is shown right away even when older; the newer
 * copy replaces it once it arrives.
 */
export const youtubeCacheMaxAge = {
  /** The subscription list (also carries the "new items" counts). */
  subscriptions: 6 * HOUR,
  /** YouTube's relevance and unread orders. */
  subscriptionRankings: 6 * HOUR,
  /** Each channel's newest upload, read from the free uploads feeds (one request each). */
  latestUploads: HOUR,
  /** On pull to refresh, latest uploads newer than this are not checked again. */
  latestUploadsOnRefresh: HOUR / 4,
  /** The first page of a channel's videos (older pages are not cached). */
  channelVideos: HOUR,
  /** The user's own playlists, offered when saving a video. */
  playlists: 6 * HOUR,
  /** A channel's banner, handle, counts and description. */
  channelProfile: 24 * HOUR,
  /** The playlists a channel made, on its Playlists tab. */
  channelPlaylists: 6 * HOUR,
  /** The first page of a playlist opened from a channel. */
  playlistVideos: HOUR,
  /** A channel's 15 newest uploads from its free RSS feed, for the topic feeds. */
  channelFeedVideos: HOUR,
} as const;

export const youtubeCacheEntryNames = {
  // Renamed from 'subscriptions' so short lists from the old alphabetical fetch aren't reused.
  subscriptions: 'subscribedChannelSet',
  subscriptionRanking: (order: string) => `subscriptionRanking:${order}`,
  latestUploads: 'latestUploads',
  channelVideos: (channelId: string) => `channelVideos:${channelId}`,
  playlists: 'playlists',
  channelProfile: (channelId: string) => `channelProfile:${channelId}`,
  channelPlaylists: (channelId: string) => `channelPlaylists:${channelId}`,
  playlistVideos: (playlistId: string) => `playlistVideos:${playlistId}`,
  channelFeedVideos: (channelId: string) => `channelFeedVideos:${channelId}`,
  /**
   * Lengths and shapes (vertical or not) of videos in the feeds; they never change, so the
   * entry has no maximum age.
   */
  videoLengths: 'videoLengths',
} as const;
