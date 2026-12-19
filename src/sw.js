import { clientsClaim, setCacheNameDetails } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';

const CACHE_VERSION = 'v1';

setCacheNameDetails({
  prefix: 'parksmart',
  suffix: CACHE_VERSION,
  precache: 'shell',
  runtime: 'runtime',
});

clientsClaim();

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

// SPA navigation fallback: serves precached /index.html offline for all app
// routes (both installed PWA and regular browser visits). Falls back to
// /offline.html if index.html is unavailable.
const appShellHandler = createHandlerBoundToURL('/index.html');
const navigationRoute = new NavigationRoute(
  async (params) => {
    try {
      return await appShellHandler(params);
    } catch {
      const offline = await caches.match('/offline.html');
      return offline || Response.error();
    }
  },
  {
    denylist: [
      /^\/assets\//,
      /^\/icons\//,
      /^\/images\//,
      /^\/offline\.html$/,
      /^\/manifest\.webmanifest$/,
      /^\/sw\.js$/,
      /^\/workbox-.*\.js$/,
    ],
  },
);
registerRoute(navigationRoute);

// OpenStreetMap / Leaflet tiles: CacheFirst with strict count & age limits.
registerRoute(
  ({ url, request }) => request.method === 'GET' && url.origin === 'https://tile.openstreetmap.org',
  new CacheFirst({
    cacheName: `parksmart-tiles-${CACHE_VERSION}`,
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({
        maxEntries: 600,
        maxAgeSeconds: 14 * 24 * 60 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  }),
);

// Local static images & PWA icons
registerRoute(
  ({ url, request }) =>
    request.method === 'GET' &&
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/images/') || url.pathname.startsWith('/icons/') || url.pathname === '/favicon.svg' || url.pathname === '/logo.svg'),
  new CacheFirst({
    cacheName: `parksmart-images-${CACHE_VERSION}`,
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({
        maxEntries: 100,
        maxAgeSeconds: 30 * 24 * 60 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  }),
);

// Public approved lane photos from Supabase Storage (GET only)
registerRoute(
  ({ url, request }) =>
    request.method === 'GET' &&
    url.hostname.endsWith('.supabase.co') &&
    url.pathname.includes('/storage/v1/object/sign/submission-photos/'),
  new StaleWhileRevalidate({
    cacheName: `parksmart-zone-photos-${CACHE_VERSION}`,
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({
        maxEntries: 60,
        maxAgeSeconds: 24 * 60 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  }),
);

// Public parking_zones discovery GET only; never cache auth, mutations, or private RPCs.
registerRoute(
  ({ url, request }) =>
    request.method === 'GET' &&
    url.hostname.endsWith('.supabase.co') &&
    url.pathname === '/rest/v1/parking_zones',
  new NetworkFirst({
    cacheName: `parksmart-public-zones-${CACHE_VERSION}`,
    networkTimeoutSeconds: 4,
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({
        maxEntries: 20,
        maxAgeSeconds: 24 * 60 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  }),
);
