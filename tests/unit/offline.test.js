import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  __resetOfflineStoreForTests,
  saveZones,
  getCachedZones,
  saveZoneStatuses,
  getCachedZoneStatuses,
  saveQrMapping,
  resolveCachedQr,
  saveFavourites,
  getCachedFavourites,
  setLocalFavourite,
  enqueueAction,
  getSyncQueue,
  clearUserOfflineData,
  sha256Hex,
  updateQueueItem,
} from '../../src/offline/db';
import { processSyncQueue } from '../../src/offline/syncEngine';
import { AppError } from '../../src/utils/errorHandler';

beforeEach(async () => {
  await __resetOfflineStoreForTests();
});

describe('offline IndexedDB store & limits', () => {
  it('stores and retrieves cached zones sorted by name', async () => {
    await saveZones([
      { id: 'z2', name: 'Sadar Bazaar', area: 'Sadar', is_active: true },
      { id: 'z1', name: 'Dharampeth West', area: 'Dharampeth', is_active: true },
    ]);
    const zones = await getCachedZones();
    expect(zones.map((z) => z.id)).toEqual(['z1', 'z2']);
  });

  it('stores QR tokens as SHA-256 hashes (never plaintext) and resolves cached lane', async () => {
    const token = 'secret-qr-token-nagpur-123';
    const hash = await sha256Hex(token);
    expect(hash).not.toBe(token);
    expect(hash.length).toBeGreaterThanOrEqual(8);

    await saveQrMapping(token, { id: 'z1', name: 'Variety Square Lane', area: 'Sitabuldi' });
    const entry = await resolveCachedQr(token);
    expect(entry).toMatchObject({
      tokenHash: hash,
      zoneId: 'z1',
      zoneName: 'Variety Square Lane',
      area: 'Sitabuldi',
    });
    expect(await resolveCachedQr('wrong-token')).toBeNull();
  });

  it('isolates favourites and sync queues by userId and clears safely', async () => {
    await saveFavourites('user-a', [{ zone_id: 'z1' }]);
    await setLocalFavourite('user-b', 'z2', true);
    await enqueueAction({ userId: 'user-a', type: 'add_favourite', payload: { zoneId: 'z3' }, dedupeKey: 'fav:user-a:z3' });
    await enqueueAction({ userId: 'user-b', type: 'add_favourite', payload: { zoneId: 'z4' }, dedupeKey: 'fav:user-b:z4' });

    expect((await getCachedFavourites('user-a')).map((f) => f.zone_id)).toEqual(['z1']);
    expect((await getCachedFavourites('user-b')).map((f) => f.zone_id)).toEqual(['z2']);

    await clearUserOfflineData('user-a', { includeQueue: false });
    expect(await getCachedFavourites('user-a')).toEqual([]);
    expect((await getSyncQueue('user-a')).length).toBe(1);
    expect((await getCachedFavourites('user-b')).map((f) => f.zone_id)).toEqual(['z2']);

    await clearUserOfflineData('user-a', { includeQueue: true });
    expect(await getSyncQueue('user-a')).toEqual([]);
  });

  it('deduplicates repeated reports per zone and collapses opposite favourite toggles', async () => {
    const r1 = await enqueueAction({
      userId: 'u1',
      type: 'report_availability',
      payload: { zoneId: 'z1', status: 'available', note: 'first' },
      dedupeKey: 'report:u1:z1',
    });
    const r2 = await enqueueAction({
      userId: 'u1',
      type: 'report_availability',
      payload: { zoneId: 'z1', status: 'limited', note: 'updated' },
      dedupeKey: 'report:u1:z1',
    });
    expect(r1.collapsed).toBe(false);
    expect(r2.deduped).toBe(true);

    await enqueueAction({
      userId: 'u1',
      type: 'add_favourite',
      payload: { zoneId: 'z2' },
      dedupeKey: 'fav:u1:z2',
    });
    const collapsed = await enqueueAction({
      userId: 'u1',
      type: 'remove_favourite',
      payload: { zoneId: 'z2' },
      dedupeKey: 'fav:u1:z2',
    });
    expect(collapsed.collapsed).toBe(true);

    const q = await getSyncQueue('u1');
    expect(q).toHaveLength(1);
    expect(q[0].payload).toMatchObject({ zoneId: 'z1', status: 'limited', note: 'updated' });
  });

  it('enforces queue capacity limit per user (100 items)', async () => {
    for (let i = 0; i < 105; i++) {
      await enqueueAction({ userId: 'u1', type: 'add_favourite', payload: { zoneId: `z-${i}` } });
    }
    const q = await getSyncQueue('u1');
    expect(q.length).toBe(100);
  });

  it('saves and filters cached zone statuses', async () => {
    await saveZoneStatuses({
      z1: { zone_id: 'z1', status: 'available', updated_at: new Date().toISOString() },
      z2: { zone_id: 'z2', status: 'full', updated_at: new Date().toISOString() },
    });
    const filtered = await getCachedZoneStatuses(['z2']);
    expect(Object.keys(filtered)).toEqual(['z2']);
    expect(filtered.z2.status).toBe('full');
  });
});

describe('offline sync engine', () => {
  it('skips when offline and syncs queued actions when online returns', async () => {
    await enqueueAction({
      userId: 'u1',
      type: 'report_availability',
      payload: { zoneId: 'z1', status: 'available', note: 'Clear spots' },
      dedupeKey: 'report:u1:z1',
    });
    await enqueueAction({
      userId: 'u1',
      type: 'add_favourite',
      payload: { zoneId: 'z1' },
      dedupeKey: 'fav:u1:z1',
    });

    const executors = {
      reportAvailability: vi.fn().mockResolvedValue({ ok: true }),
      addFavourite: vi.fn().mockResolvedValue(undefined),
      removeFavourite: vi.fn().mockResolvedValue(undefined),
    };

    const offlineRes = await processSyncQueue({ userId: 'u1', online: false, executors });
    expect(offlineRes.skipped).toBe(true);
    expect(executors.reportAvailability).not.toHaveBeenCalled();

    const onlineRes = await processSyncQueue({ userId: 'u1', online: true, executors });
    expect(onlineRes).toEqual({ synced: 2, conflicts: 0, pending: 0, skipped: false });
    expect(executors.reportAvailability).toHaveBeenCalledWith('z1', 'available', 'Clear spots');
    expect(executors.addFavourite).toHaveBeenCalledWith('u1', 'z1');
    expect(await getSyncQueue('u1')).toEqual([]);
  });

  it('prevents concurrent duplicate syncs via single-flight mutex', async () => {
    await enqueueAction({
      userId: 'u1',
      type: 'add_favourite',
      payload: { zoneId: 'z1' },
      dedupeKey: 'fav:u1:z1',
    });
    let release;
    const gate = new Promise((r) => {
      release = r;
    });
    const executors = {
      reportAvailability: vi.fn(),
      addFavourite: vi.fn().mockImplementation(() => gate),
      removeFavourite: vi.fn(),
    };

    const p1 = processSyncQueue({ userId: 'u1', online: true, executors });
    const p2 = processSyncQueue({ userId: 'u1', online: true, executors });
    release();
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(executors.addFavourite).toHaveBeenCalledTimes(1);
    expect(r1).toEqual(r2);
  });

  it('marks availability reports older than 30 minutes as expired conflicts instead of submitting as live', async () => {
    const { item } = await enqueueAction({
      userId: 'u1',
      type: 'report_availability',
      payload: { zoneId: 'z1', status: 'available' },
      dedupeKey: 'report:u1:z1',
    });
    const staleCreated = new Date(Date.now() - 31 * 60 * 1000).toISOString();
    await updateQueueItem(item.id, { clientCreatedAt: staleCreated });

    const executors = {
      reportAvailability: vi.fn(),
      addFavourite: vi.fn(),
      removeFavourite: vi.fn(),
    };

    const res = await processSyncQueue({ userId: 'u1', online: true, executors });
    expect(res).toEqual({ synced: 0, conflicts: 1, pending: 0, skipped: false });
    expect(executors.reportAvailability).not.toHaveBeenCalled();

    const q = await getSyncQueue('u1');
    expect(q[0]).toMatchObject({ status: 'conflict', lastError: 'expired_offline' });
  });

  it('handles duplicate/not_found favourites idempotently and marks cooldown conflicts', async () => {
    await enqueueAction({ userId: 'u1', type: 'add_favourite', payload: { zoneId: 'z1' } });
    await enqueueAction({ userId: 'u1', type: 'remove_favourite', payload: { zoneId: 'z2' } });
    await enqueueAction({ userId: 'u1', type: 'report_availability', payload: { zoneId: 'z3', status: 'full' } });

    const executors = {
      addFavourite: vi.fn().mockRejectedValue(new AppError('duplicate')),
      removeFavourite: vi.fn().mockRejectedValue(new AppError('not_found')),
      reportAvailability: vi.fn().mockRejectedValue(new AppError('rate_limited', { field: 'zone_cooldown' })),
    };

    const res = await processSyncQueue({ userId: 'u1', online: true, executors });
    expect(res).toEqual({ synced: 2, conflicts: 1, pending: 0, skipped: false });
    const q = await getSyncQueue('u1');
    expect(q).toHaveLength(1);
    expect(q[0]).toMatchObject({ status: 'conflict', lastError: 'zone_cooldown' });
  });

  it('applies exponential backoff for transient network failures and fails after 5 attempts', async () => {
    await enqueueAction({ userId: 'u1', type: 'add_favourite', payload: { zoneId: 'z1' } });
    const executors = {
      reportAvailability: vi.fn(),
      addFavourite: vi.fn().mockRejectedValue(new AppError('network')),
      removeFavourite: vi.fn(),
    };

    let now = 1_000_000;
    for (let attempt = 1; attempt <= 4; attempt++) {
      const r = await processSyncQueue({ userId: 'u1', online: true, executors, nowMs: now });
      expect(r.pending).toBe(1);
      expect(r.conflicts).toBe(0);
      const q = await getSyncQueue('u1');
      expect(q[0].retryCount).toBe(attempt);
      expect(q[0].status).toBe('pending');
      expect(q[0].nextRetryAt).toBeGreaterThan(now);
      now = q[0].nextRetryAt;
    }

    const finalRes = await processSyncQueue({ userId: 'u1', online: true, executors, nowMs: now });
    expect(finalRes).toEqual({ synced: 0, conflicts: 1, pending: 0, skipped: false });
    const q = await getSyncQueue('u1');
    expect(q[0]).toMatchObject({ status: 'failed', retryCount: 5, lastError: 'network' });
  });
});
