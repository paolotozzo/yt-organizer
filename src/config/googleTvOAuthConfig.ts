import Constants from 'expo-constants';

import type { GoogleDeviceClient } from '@/features/auth/tv/googleDeviceAuthorization';

/**
 * Reads the "TVs and Limited Input devices" OAuth client that `app.config.ts` embeds under
 * `extra.googleTvOAuth` in TV builds (from GOOGLE_TV_OAUTH_CLIENT_ID and _SECRET).
 */
export function readGoogleTvOAuthClient(): GoogleDeviceClient {
  const googleTvOAuth = Constants.expoConfig?.extra?.googleTvOAuth as
    | Partial<GoogleDeviceClient>
    | undefined;

  if (!googleTvOAuth?.clientId || !googleTvOAuth.clientSecret) {
    throw new Error(
      'The TV OAuth client is missing. Set GOOGLE_TV_OAUTH_CLIENT_ID and GOOGLE_TV_OAUTH_CLIENT_SECRET in .env.local, then restart Metro with npm run start:tv.',
    );
  }

  return { clientId: googleTvOAuth.clientId, clientSecret: googleTvOAuth.clientSecret };
}
