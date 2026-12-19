/** Served from the site's root (public/service-worker.js), so it covers every page. */
const SERVICE_WORKER_URL = '/service-worker.js';

/**
 * Registers the service worker that makes the web app installable and able to open offline.
 * Skipped in development, where the dev server's files change on every edit.
 */
export function registerServiceWorker(): void {
  if (__DEV__ || !('serviceWorker' in navigator)) {
    return;
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker.register(SERVICE_WORKER_URL).catch((error: unknown) => {
      console.warn('Could not register the service worker', error);
    });
  });
}
