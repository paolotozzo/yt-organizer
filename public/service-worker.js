/*
 * VidBento's service worker: it makes the web app installable and lets it open without a
 * network, showing the data the app keeps in the browser.
 *
 * - Pages: from the network, falling back to the saved app shell when offline.
 * - Scripts and assets under /_expo/static/: their names change with every build, so a saved
 *   copy never goes stale; they are served from the cache first.
 * - Everything else (VidBento's /api, YouTube, Google, Firebase) goes straight to the network:
 *   the app handles those answers and their caching itself.
 */

const SHELL_CACHE = 'vidbento-shell-v2';
const STATIC_CACHE = 'vidbento-static-v1';
/** Older builds' files are dropped beyond this many, oldest first. */
const MAX_STATIC_ENTRIES = 80;
const APP_SHELL_URL = '/';
const SHELL_FILES = [APP_SHELL_URL, '/manifest.webmanifest', '/icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  const currentCaches = [SHELL_CACHE, STATIC_CACHE];
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((name) => !currentCaches.includes(name)).map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(serveAppPage(request));
  } else if (url.pathname.startsWith('/_expo/static/')) {
    event.respondWith(serveBuildFile(request));
  }
});

/** The latest page from the network, saved as the offline shell; the saved one when offline. */
async function serveAppPage(request) {
  const cache = await caches.open(SHELL_CACHE);

  try {
    // Revalidated with the server every time, so a new build shows on the next reload instead of
    // a page the browser kept from an earlier visit.
    const response = await fetch(request.url, { cache: 'no-cache', credentials: 'same-origin' });

    if (response.ok) {
      await cache.put(APP_SHELL_URL, response.clone());
    }

    return response;
  } catch (error) {
    const savedShell = await cache.match(APP_SHELL_URL);

    if (savedShell) {
      return savedShell;
    }

    throw error;
  }
}

async function serveBuildFile(request) {
  const cache = await caches.open(STATIC_CACHE);
  const savedResponse = await cache.match(request);

  if (savedResponse) {
    return savedResponse;
  }

  const response = await fetch(request);

  if (response.ok) {
    await cache.put(request, response.clone());
    await trimCache(cache);
  }

  return response;
}

async function trimCache(cache) {
  const keys = await cache.keys();
  const excess = keys.length - MAX_STATIC_ENTRIES;

  for (const key of keys.slice(0, Math.max(excess, 0))) {
    await cache.delete(key);
  }
}
