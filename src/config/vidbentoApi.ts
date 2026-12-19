/**
 * VidBento's own server (Firebase Functions in firebase/functions), served by Firebase Hosting.
 * The phone and TV apps call it at api.vidbento.com.
 */
const VIDBENTO_API_ORIGIN = 'https://api.vidbento.com';

/** The address of an endpoint of VidBento's server, e.g. `/sign-in`. */
export function buildVidbentoApiUrl(path: `/${string}`): string {
  return `${VIDBENTO_API_ORIGIN}${path}`;
}
