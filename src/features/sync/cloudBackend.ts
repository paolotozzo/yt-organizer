/**
 * Cloud sync's Firebase code, loaded on first use. On the web, Firebase's SDK is most of the
 * app's code (about 850 KB), and sync only starts after sign-in, so the first screen opens
 * without waiting for it. Phones and TVs bundle it all anyway; the promise settles at once.
 */
export type CloudBackend = typeof import('./cloudBackendModules');

let backendLoad: Promise<CloudBackend> | null = null;

export function loadCloudBackend(): Promise<CloudBackend> {
  backendLoad ??= import('./cloudBackendModules').catch((error: unknown) => {
    // A failed download (e.g. offline on the web) is tried again by the next caller.
    backendLoad = null;
    throw error;
  });
  return backendLoad;
}
