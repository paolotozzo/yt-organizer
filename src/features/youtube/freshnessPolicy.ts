/**
 * When data from YouTube is fetched: how long each kind is used, how often it may be checked,
 * and when failed requests are tried again. Every rule of this kind lives here.
 */

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

/**
 * How long cached YouTube data is used before the app asks YouTube again. Pull to refresh
 * doesn't wait for it. Cached data is shown right away even when older; the newer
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
  /** Which videos are in each of the user's playlists, for the ticks when saving a video. */
  playlistContents: 6 * HOUR,
  /** A channel's banner, handle, counts and description. */
  channelProfile: 24 * HOUR,
  /** The playlists a channel made, on its Playlists tab. */
  channelPlaylists: 6 * HOUR,
  /** The first page of a playlist opened from a channel. */
  playlistVideos: HOUR,
  /** A channel's 15 newest uploads from its free RSS feed, for the topic feeds. */
  channelFeedVideos: HOUR,
} as const;

/** Pull to refresh leaves feeds read this recently alone: another screen just fetched them. */
export const MANUAL_REFRESH_MINIMUM_AGE_MILLISECONDS = 2 * MINUTE;

/** Data checked this recently is not checked again on its own, whether that worked or not. */
export const RECHECK_MINIMUM_INTERVAL_MILLISECONDS = MINUTE;

/** While the app stays open, data past its maximum age is looked for this often. */
export const OPEN_APP_RECHECK_INTERVAL_MILLISECONDS = 10 * MINUTE;

/**
 * Pauses before each new try of the feeds that failed; the last one repeats. The feeds fail for
 * seconds to minutes at a time, so a few quick tries are followed by ever rarer ones.
 */
export const FAILED_FEED_RETRY_DELAYS_MILLISECONDS: readonly number[] = [
  15 * SECOND,
  45 * SECOND,
  2 * MINUTE,
  5 * MINUTE,
  15 * MINUTE,
];

/** Pauses before each new try of a failed API request; the last one repeats. */
export const FAILED_RESOURCE_RETRY_DELAYS_MILLISECONDS: readonly number[] = [
  30 * SECOND,
  2 * MINUTE,
  10 * MINUTE,
  30 * MINUTE,
];

/** After a quota or sign-in problem, trying again sooner than this can't help. */
export const BLOCKED_RESOURCE_RECHECK_INTERVAL_MILLISECONDS = 30 * MINUTE;

/** When feeds can't say whether a channel's page is still current, it is used this long. */
export const UNVERIFIED_CHANNEL_VIDEOS_MAX_AGE_MILLISECONDS = 24 * HOUR;

/** How YouTube's free feeds are asked: few at a time, and not for a while when it is busy. */
export const feedRequestLimits = {
  concurrentRequests: 4,
  /** This many busy answers among the last ones pause all feed requests. */
  busyAnswersBeforePause: 3,
  recentAnswerCount: 10,
  /** The first pause, when YouTube doesn't say how long to wait; each next one is doubled. */
  firstPauseMilliseconds: 30 * SECOND,
  longestPauseMilliseconds: 5 * MINUTE,
  /** The longest pause taken when YouTube does say how long to wait. */
  longestRequestedPauseMilliseconds: HOUR,
} as const;

/** Feeds arriving during a check show at most this often, so a TV isn't busy redrawing. */
export const FEED_PUBLISH_INTERVAL_MILLISECONDS = SECOND;

/** Latest upload times found in this time are saved on the device together. */
export const LATEST_UPLOADS_SAVE_DELAY_MILLISECONDS = 2 * SECOND;

/** Lookups of fewer video lengths than fit in one request start at most this often. */
export const VIDEO_LENGTH_LOOKUP_INTERVAL_MILLISECONDS = 3 * SECOND;

export const youtubeCacheEntryNames = {
  // Renamed from 'subscriptions' so short lists from the old alphabetical fetch aren't reused.
  subscriptions: 'subscribedChannelSet',
  subscriptionRanking: (order: string) => `subscriptionRanking:${order}`,
  latestUploads: 'latestUploads',
  channelVideos: (channelId: string) => `channelVideos:${channelId}`,
  /** A channel's long videos or its Shorts, from their own upload playlist. */
  channelUploadsPlaylist: (playlistId: string) => `channelUploadsPlaylist:${playlistId}`,
  playlists: 'playlists',
  playlistContents: (playlistId: string) => `playlistContents:${playlistId}`,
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
