/**
 * IndexedDB offline store for ParkSmart Nagpur.
 * Shared identically by installed PWAs and standard browser tabs.
 * Enforces per-store capacity limits, data expiry, SHA-256 QR token hashing,
 * and strict per-user isolation for favourites, user snapshots, and sync queue.
 */
const DB_NAME = 'parksmart-nagpur-offline';
const DB_VERSION = 1;

const STORES = {
  zones: { keyPath: 'id' },
  zoneStatuses: { keyPath: 'zone_id' },
  qrCache: { keyPath: 'tokenHash' },
  favourites: { keyPath: 'id', indexes: [{ name: 'userId', keyPath: 'userId' }] },
  userCache: { keyPath: 'id', indexes: [{ name: 'userId', keyPath: 'userId' }] },
  syncQueue: { keyPath: 'id', indexes: [{ name: 'userId', keyPath: 'userId' }, { name: 'status', keyPath: 'status' }] },
  meta: { keyPath: 'key' },
};

const LIMITS = {
  zones: 500,
  zonesTtlMs: 7 * 24 * 60 * 60 * 1000,
  qrCache: 100,
  qrTtlMs: 30 * 24 * 60 * 60 * 1000,
  favouritesPerUser: 200,
  userCacheTtlMs: 7 * 24 * 60 * 60 * 1000,
  queuePerUser: 100,
};

let dbPromise = null;
const memoryFallback = new Map();

function getMemoryStore(name) {
  if (!memoryFallback.has(name)) memoryFallback.set(name, new Map());
  return memoryFallback.get(name);
}

function hasIndexedDb() {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openDb() {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const [name, cfg] of Object.entries(STORES)) {
          if (!db.objectStoreNames.contains(name)) {
            const store = db.createObjectStore(name, { keyPath: cfg.keyPath });
            for (const idx of cfg.indexes || []) {
              store.createIndex(idx.name, idx.keyPath, { unique: false });
            }
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbAll(storeName) {
  const db = await openDb();
  if (!db) return [...getMemoryStore(storeName).values()];
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(storeName, key) {
  const db = await openDb();
  if (!db) return getMemoryStore(storeName).get(key) ?? null;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbPutMany(storeName, records) {
  if (!records.length) return;
  const db = await openDb();
  if (!db) {
    const m = getMemoryStore(storeName);
    const kp = STORES[storeName].keyPath;
    for (const r of records) m.set(r[kp], r);
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const r of records) store.put(r);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDeleteMany(storeName, keys) {
  if (!keys.length) return;
  const db = await openDb();
  if (!db) {
    const m = getMemoryStore(storeName);
    for (const k of keys) m.delete(k);
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const k of keys) store.delete(k);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbClearStore(storeName) {
  const db = await openDb();
  if (!db) {
    getMemoryStore(storeName).clear();
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function __resetOfflineStoreForTests() {
  memoryFallback.clear();
  if (!hasIndexedDb()) return;
  for (const name of Object.keys(STORES)) {
    await idbClearStore(name).catch(() => {});
  }
}

export async function sha256Hex(value) {
  const text = String(value || '');
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Deterministic non-crypto fallback for bare test runtimes without WebCrypto subtle
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fallback-${(h >>> 0).toString(16)}`;
}

/* ---------------- meta ---------------- */

export async function setMeta(key, value) {
  await idbPutMany('meta', [{ key, value, updatedAt: new Date().toISOString() }]);
}

export async function getMeta(key) {
  const row = await idbGet('meta', key);
  return row ? row.value : null;
}

export async function getSyncMeta() {
  const [zonesLastSync, statusesLastSync] = await Promise.all([getMeta('zones_last_sync'), getMeta('statuses_last_sync')]);
  return { zonesLastSync, statusesLastSync };
}

/* ---------------- zones & statuses ---------------- */

export async function saveZones(zones) {
  const nowIso = new Date().toISOString();
  const list = (zones || []).slice(0, LIMITS.zones).map((z) => ({ ...z, cachedAt: nowIso }));
  await idbClearStore('zones');
  await idbPutMany('zones', list);
  await setMeta('zones_last_sync', nowIso);
}

export async function saveZone(zone) {
  if (!zone?.id) return;
  const nowIso = new Date().toISOString();
  await idbPutMany('zones', [{ ...zone, cachedAt: nowIso }]);
}

export async function getCachedZones() {
  const rows = await idbAll('zones');
  const cutoff = Date.now() - LIMITS.zonesTtlMs;
  const fresh = [];
  const expiredKeys = [];
  for (const r of rows) {
    const t = r.cachedAt ? new Date(r.cachedAt).getTime() : Date.now();
    if (t >= cutoff) fresh.push(r);
    else expiredKeys.push(r.id);
  }
  if (expiredKeys.length) await idbDeleteMany('zones', expiredKeys).catch(() => {});
  return fresh.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
}

export async function getCachedZone(zoneId) {
  const row = await idbGet('zones', zoneId);
  if (!row) return null;
  const t = row.cachedAt ? new Date(row.cachedAt).getTime() : Date.now();
  if (t < Date.now() - LIMITS.zonesTtlMs) return null;
  return row;
}

export async function saveZoneStatuses(statusById) {
  const nowIso = new Date().toISOString();
  const rows = Object.values(statusById || {}).map((row) => ({ ...row, fetchedAt: nowIso }));
  await idbClearStore('zoneStatuses');
  await idbPutMany('zoneStatuses', rows);
  await setMeta('statuses_last_sync', nowIso);
}

export async function getCachedZoneStatuses(zoneIds = null) {
  const rows = await idbAll('zoneStatuses');
  const want = Array.isArray(zoneIds) ? new Set(zoneIds) : null;
  const map = {};
  for (const r of rows) {
    if (!want || want.has(r.zone_id)) map[r.zone_id] = r;
  }
  return map;
}

/* ---------------- QR cache (hashed tokens only) ---------------- */

export async function saveQrMapping(token, zone) {
  if (!token || !zone?.id) return;
  const tokenHash = await sha256Hex(token);
  const nowIso = new Date().toISOString();
  const existing = await idbAll('qrCache');
  if (existing.length >= LIMITS.qrCache) {
    const oldest = [...existing].sort((a, b) => new Date(a.cachedAt).getTime() - new Date(b.cachedAt).getTime());
    await idbDeleteMany('qrCache', oldest.slice(0, existing.length - LIMITS.qrCache + 1).map((x) => x.tokenHash));
  }
  await idbPutMany('qrCache', [
    {
      tokenHash,
      zoneId: zone.id,
      zoneName: zone.name || null,
      area: zone.area || null,
      cachedAt: nowIso,
    },
  ]);
  await saveZone(zone);
}

export async function resolveCachedQr(token) {
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const entry = await idbGet('qrCache', tokenHash);
  if (!entry) return null;
  const age = Date.now() - new Date(entry.cachedAt).getTime();
  if (age > LIMITS.qrTtlMs) {
    await idbDeleteMany('qrCache', [tokenHash]).catch(() => {});
    return null;
  }
  return entry;
}

/* ---------------- favourites (per-user) ---------------- */

export async function saveFavourites(userId, rows) {
  if (!userId) return;
  const all = await idbAll('favourites');
  const removeKeys = all.filter((r) => r.userId === userId).map((r) => r.id);
  if (removeKeys.length) await idbDeleteMany('favourites', removeKeys);
  const items = (rows || []).slice(0, LIMITS.favouritesPerUser).map((r) => ({
    id: `${userId}:${r.zone_id}`,
    userId,
    zone_id: r.zone_id,
    created_at: r.created_at || new Date().toISOString(),
  }));
  await idbPutMany('favourites', items);
}

export async function getCachedFavourites(userId) {
  if (!userId) return [];
  const all = await idbAll('favourites');
  return all.filter((r) => r.userId === userId).map((r) => ({ id: r.id, zone_id: r.zone_id, created_at: r.created_at }));
}

export async function setLocalFavourite(userId, zoneId, isFavourite) {
  if (!userId || !zoneId) return;
  const id = `${userId}:${zoneId}`;
  if (isFavourite) {
    await idbPutMany('favourites', [{ id, userId, zone_id: zoneId, created_at: new Date().toISOString() }]);
  } else {
    await idbDeleteMany('favourites', [id]);
  }
}

/* ---------------- per-user read-only snapshots ---------------- */

export async function saveUserCache(userId, key, data) {
  if (!userId || !key) return;
  await idbPutMany('userCache', [{ id: `${userId}:${key}`, userId, key, data, cachedAt: new Date().toISOString() }]);
}

export async function getUserCache(userId, key) {
  if (!userId || !key) return null;
  const row = await idbGet('userCache', `${userId}:${key}`);
  if (!row) return null;
  const age = Date.now() - new Date(row.cachedAt).getTime();
  if (age > LIMITS.userCacheTtlMs) {
    await idbDeleteMany('userCache', [row.id]).catch(() => {});
    return null;
  }
  return row;
}

export async function clearUserOfflineData(userId, { includeQueue = false } = {}) {
  if (!userId) return;
  const [favs, caches] = await Promise.all([idbAll('favourites'), idbAll('userCache')]);
  await idbDeleteMany('favourites', favs.filter((f) => f.userId === userId).map((f) => f.id));
  await idbDeleteMany('userCache', caches.filter((c) => c.userId === userId).map((c) => c.id));
  if (includeQueue) {
    const q = await idbAll('syncQueue');
    await idbDeleteMany('syncQueue', q.filter((x) => x.userId === userId).map((x) => x.id));
  }
}

/* ---------------- persistent pending-sync queue ---------------- */

function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `q-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Enqueues an offline mutation with deduplication:
 * - Opposite favourite toggles for the same zone collapse cleanly.
 * - Repeated pending availability reports for the same zone update in place.
 */
export async function enqueueAction({ userId, type, payload, dedupeKey = null, label = '' }) {
  if (!userId) throw new Error('not_authenticated');
  const all = await idbAll('syncQueue');
  const mine = all.filter((x) => x.userId === userId);
  const nowIso = new Date().toISOString();

  if (dedupeKey) {
    const existing = mine.find((x) => x.dedupeKey === dedupeKey && x.status === 'pending');
    if (existing) {
      if ((existing.type === 'add_favourite' && type === 'remove_favourite') || (existing.type === 'remove_favourite' && type === 'add_favourite')) {
        await idbDeleteMany('syncQueue', [existing.id]);
        return { collapsed: true, item: null };
      }
      const updated = {
        ...existing,
        type,
        payload,
        label: label || existing.label,
        clientCreatedAt: nowIso,
        updatedAt: nowIso,
      };
      await idbPutMany('syncQueue', [updated]);
      return { collapsed: false, deduped: true, item: updated };
    }
  }

  // Prune oldest non-pending or oldest items if at cap
  if (mine.length >= LIMITS.queuePerUser) {
    const sorted = [...mine].sort((a, b) => new Date(a.clientCreatedAt).getTime() - new Date(b.clientCreatedAt).getTime());
    const toRemove = sorted.slice(0, mine.length - LIMITS.queuePerUser + 1).map((x) => x.id);
    await idbDeleteMany('syncQueue', toRemove);
  }

  const item = {
    id: newId(),
    userId,
    type,
    dedupeKey,
    payload,
    label,
    status: 'pending',
    retryCount: 0,
    nextRetryAt: 0,
    lastError: null,
    clientCreatedAt: nowIso,
    updatedAt: nowIso,
  };
  await idbPutMany('syncQueue', [item]);
  return { collapsed: false, deduped: false, item };
}

export async function getSyncQueue(userId) {
  if (!userId) return [];
  const all = await idbAll('syncQueue');
  return all
    .filter((x) => x.userId === userId)
    .sort((a, b) => new Date(a.clientCreatedAt).getTime() - new Date(b.clientCreatedAt).getTime());
}

export async function updateQueueItem(id, patch) {
  const existing = await idbGet('syncQueue', id);
  if (!existing) return null;
  const next = { ...existing, ...patch, updatedAt: new Date().toISOString() };
  await idbPutMany('syncQueue', [next]);
  return next;
}

export async function removeQueueItem(id) {
  await idbDeleteMany('syncQueue', [id]);
}
