/**
 * The web app reaches VidBento's server on its own origin, under /api (see the app site's
 * rewrites in firebase/firebase.json). Same-origin calls need no CORS, and the sign-in cookie
 * stays first-party, so browsers that block third-party cookies keep it.
 */
const VIDBENTO_API_PATH_PREFIX = '/api';

/** The address of an endpoint of VidBento's server, e.g. `/sign-in`. */
export function buildVidbentoApiUrl(path: `/${string}`): string {
  return `${VIDBENTO_API_PATH_PREFIX}${path}`;
}
