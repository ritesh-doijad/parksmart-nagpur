/**
 * Lightweight offline map tile helper for Nagpur (Sitabuldi, Dharampeth, Sadar).
 * Only fetches bounded core tiles on explicit user request; normal map browsing
 * is cached automatically by the Workbox tile CacheFirst route.
 */
const CORE_AREAS = [
  { lat: 21.1445, lng: 79.0868 }, // Sitabuldi
  { lat: 21.1392, lng: 79.0672 }, // Dharampeth
  { lat: 21.1595, lng: 79.0785 }, // Sadar
];

export function latLngToTile(lat, lng, zoom) {
  const n = 2 ** zoom;
  const x = Math.floor(((lng + 180) / 360) * n);
  const rad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
  return { x, y, z: zoom };
}

export function coreNagpurTileUrls() {
  const urls = new Set();
  for (const pt of CORE_AREAS) {
    for (const z of [14, 15]) {
      const center = latLngToTile(pt.lat, pt.lng, z);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          urls.add(`https://tile.openstreetmap.org/${z}/${center.x + dx}/${center.y + dy}.png`);
        }
      }
    }
  }
  return [...urls];
}

export async function countCachedMapTiles() {
  if (typeof caches === 'undefined') return 0;
  try {
    const names = await caches.keys();
    const tileCacheName = names.find((n) => n.startsWith('parksmart-tiles-'));
    if (!tileCacheName) return 0;
    const cache = await caches.open(tileCacheName);
    const keys = await cache.keys();
    return keys.length;
  } catch {
    return 0;
  }
}

export async function prefetchCoreNagpurTiles({ onProgress } = {}) {
  const urls = coreNagpurTileUrls();
  let done = 0;
  const cache = typeof caches !== 'undefined' ? await caches.open('parksmart-tiles-v1').catch(() => null) : null;
  const batchSize = 4;
  for (let i = 0; i < urls.length; i += batchSize) {
    const batch = urls.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (url) => {
        try {
          if (cache) {
            const hit = await cache.match(url);
            if (!hit) {
              const res = await fetch(url, { mode: 'cors' }).catch(() => fetch(url, { mode: 'no-cors' }));
              if (res && (res.ok || res.type === 'opaque')) await cache.put(url, res);
            }
          }
        } catch {
          /* ignore single tile failure */
        } finally {
          done += 1;
          onProgress?.(done, urls.length);
        }
      }),
    );
  }
  return countCachedMapTiles();
}
