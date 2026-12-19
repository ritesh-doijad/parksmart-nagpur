/**
 * Public parking discovery + driver actions (reports, sessions, favourites, QR).
 * Uses Supabase when configured; otherwise serves clearly-labelled DEMO DATA
 * read-only (all writes fail with "not_configured").
 */
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { callRpc, runQuery, requireClient } from './api';
import { DEMO_ZONES, demoZoneStatus } from '../data/demoData';
import { AppError, normalizeError } from '../utils/errorHandler';
import { QR_TOKEN_PATTERN } from '../utils/url';
import {
  enqueueAction,
  getCachedFavourites,
  getCachedZone,
  getCachedZones,
  getCachedZoneStatuses,
  getSyncQueue,
  getUserCache,
  resolveCachedQr,
  saveFavourites,
  saveQrMapping,
  saveUserCache,
  saveZone,
  saveZones,
  saveZoneStatuses,
  setLocalFavourite,
} from '../offline/db';

function isBrowserOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function isOfflineLikeError(err) {
  if (isBrowserOffline()) return true;
  const code = normalizeError(err).code;
  return code === 'offline' || code === 'network' || code === 'timeout';
}

/** Only non-internal columns are granted to anon/authenticated (see rls.sql). */
export const PUBLIC_ZONE_COLUMNS =
  'id,name,area,latitude,longitude,capacity_2w,capacity_4w,allowed_from,allowed_to,restrictions,road_notes,photo_url,verification_status,verified_at,has_partner,is_active,closed_until,closure_reason,last_report_at,is_demo';

const toNumberZone = (z) => ({ ...z, latitude: Number(z.latitude), longitude: Number(z.longitude) });

export async function fetchPublicZones() {
  if (!isSupabaseConfigured) {
    const demo = DEMO_ZONES.map(toNumberZone);
    saveZones(demo).catch(() => {});
    return demo;
  }
  if (isBrowserOffline()) {
    const cached = await getCachedZones();
    if (cached.length) return cached;
    throw new AppError('offline');
  }
  try {
    const data = await runQuery(
      supabase
        .from('parking_zones')
        .select(PUBLIC_ZONE_COLUMNS)
        // defence in depth: RLS already restricts anon to approved + active
        .eq('verification_status', 'approved')
        .eq('is_active', true)
        .order('name'),
    );
    const zones = (data || []).map(toNumberZone);
    saveZones(zones).catch(() => {});
    return zones;
  } catch (err) {
    if (isOfflineLikeError(err)) {
      const cached = await getCachedZones();
      if (cached.length) return cached;
    }
    throw err;
  }
}

export async function fetchZone(id) {
  if (!isSupabaseConfigured) {
    const z = DEMO_ZONES.find((d) => d.id === id);
    if (!z) throw new AppError('not_found');
    const zone = toNumberZone(z);
    saveZone(zone).catch(() => {});
    return zone;
  }
  if (isBrowserOffline()) {
    const cached = await getCachedZone(id);
    if (cached) return toNumberZone(cached);
    throw new AppError('offline');
  }
  try {
    const data = await runQuery(
      supabase.from('parking_zones').select(PUBLIC_ZONE_COLUMNS).eq('id', id).eq('verification_status', 'approved').eq('is_active', true).maybeSingle(),
    );
    if (!data) throw new AppError('not_found');
    const zone = toNumberZone(data);
    saveZone(zone).catch(() => {});
    return zone;
  } catch (err) {
    if (isOfflineLikeError(err)) {
      const cached = await getCachedZone(id);
      if (cached) return toNumberZone(cached);
    }
    throw err;
  }
}

/** get_zone_status() rows keyed by zone id. */
export async function fetchZoneStatus(zoneIds = null) {
  if (!isSupabaseConfigured) {
    const map = {};
    for (const row of demoZoneStatus() || []) map[row.zone_id] = row;
    saveZoneStatuses(map).catch(() => {});
    return map;
  }
  if (isBrowserOffline()) {
    return getCachedZoneStatuses(zoneIds);
  }
  try {
    const rows = await callRpc('get_zone_status', { p_zone_ids: zoneIds });
    const map = {};
    for (const row of rows || []) map[row.zone_id] = row;
    if (zoneIds === null) saveZoneStatuses(map).catch(() => {});
    return map;
  } catch (err) {
    if (isOfflineLikeError(err)) return getCachedZoneStatuses(zoneIds);
    throw err;
  }
}

/** Realtime: refresh when any public zone row changes (reports touch last_report_at). */
export function subscribeToZoneChanges(onChange, onStatus) {
  if (!isSupabaseConfigured) {
    onStatus?.('DEMO');
    return () => {};
  }
  const channel = supabase
    .channel('public-zones')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'parking_zones' }, () => onChange())
    .subscribe((status) => onStatus?.(status));
  return () => {
    supabase.removeChannel(channel);
  };
}

/** Anonymous demand signal; failures are ignored (non-critical). */
export async function logSearchEvent({ area = null, query = null, vehicle = null, location = null, zoneId = null } = {}) {
  if (!isSupabaseConfigured) return;
  try {
    await callRpc(
      'log_search_event',
      {
        p_area: area,
        p_query: query ? String(query).slice(0, 80) : null,
        p_vehicle: vehicle,
        p_lat: location?.lat ?? null,
        p_lng: location?.lng ?? null,
        p_zone_id: zoneId,
      },
      { timeoutMs: 5000 },
    );
  } catch {
    /* analytics must never break the UI */
  }
}

/* ---------------- reports ---------------- */

export function reportAvailability(zoneId, status, note = '') {
  return callRpc('report_availability', { p_zone_id: zoneId, p_status: status, p_note: note || null });
}

/**
 * Reports availability online immediately, or queues in IndexedDB when offline
 * (deduplicated per user & zone) for automatic sync on reconnection.
 */
export async function submitAvailabilityReport({ zoneId, status, note = '', userId = null, zoneName = '' }) {
  if (!isBrowserOffline()) {
    try {
      const res = await reportAvailability(zoneId, status, note);
      return { ...res, queued: false };
    } catch (err) {
      if (!userId || !isOfflineLikeError(err)) throw err;
    }
  }
  if (!userId) throw new AppError('offline');
  await enqueueAction({
    userId,
    type: 'report_availability',
    dedupeKey: `report:${userId}:${zoneId}`,
    payload: { zoneId, status, note: note || '' },
    label: zoneName,
  });
  return { queued: true };
}

export async function fetchMyRecentReports(userId) {
  const client = requireClient();
  return runQuery(
    client
      .from('parking_reports')
      .select('id,zone_id,status,source,created_at,expires_at')
      .eq('reporter_id', userId)
      .gte('created_at', new Date(Date.now() - 3600 * 1000).toISOString())
      .order('created_at', { ascending: false }),
  );
}

/* ---------------- sessions ---------------- */

export function checkIn({ zoneId = null, vehicle, qrToken = null }) {
  if (qrToken && !QR_TOKEN_PATTERN.test(qrToken)) throw new AppError('qr_invalid');
  return callRpc('check_in', { p_zone_id: zoneId, p_vehicle: vehicle, p_qr_token: qrToken });
}

export function checkOut() {
  return callRpc('check_out');
}

export async function fetchOpenSession(userId) {
  const client = requireClient();
  if (isBrowserOffline()) {
    const cached = await getUserCache(userId, 'open_session');
    return cached ? cached.data : null;
  }
  try {
    const data = await runQuery(
      client
        .from('parking_sessions')
        .select('id,zone_id,vehicle_type,via_qr,checked_in_at,checked_out_at,parking_zones(name,area)')
        .eq('driver_id', userId)
        .is('checked_out_at', null)
        .maybeSingle(),
    );
    saveUserCache(userId, 'open_session', data || null).catch(() => {});
    return data;
  } catch (err) {
    if (isOfflineLikeError(err)) {
      const cached = await getUserCache(userId, 'open_session');
      if (cached) return cached.data;
    }
    throw err;
  }
}

export async function fetchSessionHistory(userId, limit = 50) {
  const client = requireClient();
  if (isBrowserOffline()) {
    const cached = await getUserCache(userId, 'session_history');
    return cached ? cached.data : [];
  }
  try {
    const data = await runQuery(
      client
        .from('parking_sessions')
        .select('id,zone_id,vehicle_type,via_qr,checked_in_at,checked_out_at,is_demo,parking_zones(name,area)')
        .eq('driver_id', userId)
        .order('checked_in_at', { ascending: false })
        .limit(limit),
    );
    saveUserCache(userId, 'session_history', data || []).catch(() => {});
    return data;
  } catch (err) {
    if (isOfflineLikeError(err)) {
      const cached = await getUserCache(userId, 'session_history');
      if (cached) return cached.data;
    }
    throw err;
  }
}

/* ---------------- favourites ---------------- */

async function mergePendingFavourites(userId, rows) {
  const queue = await getSyncQueue(userId);
  const byZone = new Map((rows || []).map((r) => [r.zone_id, r]));
  for (const item of queue) {
    if (item.status !== 'pending' && item.status !== 'syncing') continue;
    if (item.type === 'add_favourite' && item.payload?.zoneId) {
      byZone.set(item.payload.zoneId, { id: `${userId}:${item.payload.zoneId}`, zone_id: item.payload.zoneId, created_at: item.clientCreatedAt });
    } else if (item.type === 'remove_favourite' && item.payload?.zoneId) {
      byZone.delete(item.payload.zoneId);
    }
  }
  return [...byZone.values()];
}

export async function fetchFavourites(userId) {
  const client = requireClient();
  if (isBrowserOffline()) {
    const cached = await getCachedFavourites(userId);
    return mergePendingFavourites(userId, cached);
  }
  try {
    const rows = await runQuery(client.from('favourites').select('id,zone_id,created_at').eq('user_id', userId));
    await saveFavourites(userId, rows || []);
    return mergePendingFavourites(userId, rows || []);
  } catch (err) {
    if (isOfflineLikeError(err)) {
      const cached = await getCachedFavourites(userId);
      return mergePendingFavourites(userId, cached);
    }
    throw err;
  }
}

export async function addFavourite(userId, zoneId) {
  const client = requireClient();
  return runQuery(client.from('favourites').insert({ user_id: userId, zone_id: zoneId }));
}

export async function removeFavourite(userId, zoneId) {
  const client = requireClient();
  return runQuery(client.from('favourites').delete().eq('user_id', userId).eq('zone_id', zoneId));
}

export async function toggleFavouriteOfflineAware({ userId, zoneId, zoneName = '', nextFavourite }) {
  if (!userId) throw new AppError('not_authenticated');
  if (!isBrowserOffline()) {
    try {
      if (nextFavourite) await addFavourite(userId, zoneId);
      else await removeFavourite(userId, zoneId);
      await setLocalFavourite(userId, zoneId, nextFavourite);
      return { queued: false };
    } catch (err) {
      if (!isOfflineLikeError(err)) throw err;
    }
  }
  await setLocalFavourite(userId, zoneId, nextFavourite);
  await enqueueAction({
    userId,
    type: nextFavourite ? 'add_favourite' : 'remove_favourite',
    dedupeKey: `fav:${userId}:${zoneId}`,
    payload: { zoneId },
    label: zoneName,
  });
  return { queued: true };
}

/* ---------------- QR ---------------- */

export async function resolveQrWithMeta(token) {
  if (!QR_TOKEN_PATTERN.test(token || '')) throw new AppError('qr_invalid');
  if (!isSupabaseConfigured) throw new AppError('not_configured');
  if (isBrowserOffline()) {
    const cached = await resolveCachedQr(token);
    if (cached) return { zoneId: cached.zoneId, offlineCached: true, cachedAt: cached.cachedAt };
    throw new AppError('offline');
  }
  try {
    const res = await callRpc('resolve_qr', { p_token: token });
    fetchZone(res.zone_id)
      .then((zone) => saveQrMapping(token, zone))
      .catch(() => {});
    return { zoneId: res.zone_id, offlineCached: false, cachedAt: null };
  } catch (err) {
    if (isOfflineLikeError(err)) {
      const cached = await resolveCachedQr(token);
      if (cached) return { zoneId: cached.zoneId, offlineCached: true, cachedAt: cached.cachedAt };
    }
    throw err;
  }
}

export async function resolveQrToken(token) {
  const res = await resolveQrWithMeta(token);
  return res.zoneId;
}

/* ---------------- complaints ---------------- */

export function submitComplaint({ zoneId, category, description }) {
  return callRpc('submit_complaint', { p_zone_id: zoneId || null, p_category: category, p_description: description });
}

export async function fetchMyComplaints(userId) {
  const client = requireClient();
  if (isBrowserOffline()) {
    const cached = await getUserCache(userId, 'complaints');
    return cached ? cached.data : [];
  }
  try {
    const data = await runQuery(
      client
        .from('complaints')
        .select('id,zone_id,category,description,status,resolution_note,resolved_at,created_at,parking_zones(name)')
        .eq('reporter_id', userId)
        .order('created_at', { ascending: false }),
    );
    saveUserCache(userId, 'complaints', data || []).catch(() => {});
    return data;
  } catch (err) {
    if (isOfflineLikeError(err)) {
      const cached = await getUserCache(userId, 'complaints');
      if (cached) return cached.data;
    }
    throw err;
  }
}
