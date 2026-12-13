/**
 * The YouTube OAuth scopes the app asks for. Google's app verification wants the narrowest
 * scopes that cover the shipped features, so add a scope here only together with a feature
 * that needs it.
 */
export type YoutubeScope = {
  url: string;
  label: string;
};

/** Read the subscriptions, channels, playlists and videos the app shows. */
const YOUTUBE_READONLY_SCOPE: YoutubeScope = {
  url: 'https://www.googleapis.com/auth/youtube.readonly',
  label: 'View your YouTube account',
};

/**
 * Write access, needed to add videos to the user's playlists and take them out again
 * (playlistItems.insert and playlistItems.delete).
 */
const YOUTUBE_MANAGE_SCOPE: YoutubeScope = {
  url: 'https://www.googleapis.com/auth/youtube',
  label: 'Manage your YouTube account',
};

/** The scopes the phone app asks for at sign-in. */
export const YOUTUBE_SCOPES: readonly YoutubeScope[] = [
  YOUTUBE_READONLY_SCOPE,
  YOUTUBE_MANAGE_SCOPE,
];

export const YOUTUBE_SCOPE_URLS: readonly string[] = YOUTUBE_SCOPES.map((scope) => scope.url);

/**
 * The scopes the TV app asks for. Google's device flow only allows a few scopes, so it gets the
 * main YouTube scope (browse, play, save to playlists) plus the profile to identify the account.
 */
export const TV_YOUTUBE_SCOPES: readonly YoutubeScope[] = [YOUTUBE_MANAGE_SCOPE];

export const TV_SIGN_IN_SCOPE_URLS: readonly string[] = [
  'openid',
  'email',
  'profile',
  ...TV_YOUTUBE_SCOPES.map((scope) => scope.url),
];
