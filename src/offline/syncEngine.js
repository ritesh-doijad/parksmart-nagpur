import { getSyncQueue, removeQueueItem, updateQueueItem } from './db';
import { normalizeError } from '../utils/errorHandler';
import { REPORT_TTL_MINUTES } from '../utils/trust';

const MAX_RETRIES = 5;
const PERMANENT_CODES = new Set([
  'forbidden',
  'account_disabled',
  'not_found',
  'invalid_input',
  'zone_closed',
  'duplicate',
  'not_authenticated',
  'session_expired',
]);

let syncInFlight = null;

function backoffMs(retryCount) {
  return Math.min(60000, 2000 * 2 ** Math.max(0, retryCount));
}

function isReportExpired(clientCreatedAt, nowMs = Date.now()) {
  const createdMs = new Date(clientCreatedAt).getTime();
  if (Number.isNaN(createdMs)) return true;
  return nowMs - createdMs >= REPORT_TTL_MINUTES * 60 * 1000;
}

/**
 * Synchronises pending offline mutations for the currently signed-in user.
 * Enforces:
 *  - single-flight mutex (prevents concurrent sync races)
 *  - strict userId scoping
 *  - 30-minute expiry check on queued availability reports (never submits stale reports as live)
 *  - idempotent duplicate handling & exponential backoff on transient failures
 */
export async function processSyncQueue({ userId, online = true, executors, nowMs = Date.now() }) {
  if (!userId || !online) return { synced: 0, conflicts: 0, pending: 0, skipped: true };
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    const queue = await getSyncQueue(userId);
    let synced = 0;
    let conflicts = 0;

    for (const item of queue) {
      if (item.status !== 'pending') continue;
      if (item.nextRetryAt && item.nextRetryAt > nowMs) continue;

      if (item.type === 'report_availability' && isReportExpired(item.clientCreatedAt, nowMs)) {
        await updateQueueItem(item.id, { status: 'conflict', lastError: 'expired_offline' });
        conflicts += 1;
        continue;
      }

      await updateQueueItem(item.id, { status: 'syncing' });
      try {
        if (item.type === 'report_availability') {
          await executors.reportAvailability(item.payload.zoneId, item.payload.status, item.payload.note || '');
        } else if (item.type === 'add_favourite') {
          await executors.addFavourite(userId, item.payload.zoneId);
        } else if (item.type === 'remove_favourite') {
          await executors.removeFavourite(userId, item.payload.zoneId);
        } else {
          await updateQueueItem(item.id, { status: 'failed', lastError: 'invalid_input' });
          conflicts += 1;
          continue;
        }
        await removeQueueItem(item.id);
        synced += 1;
      } catch (err) {
        const e = normalizeError(err);

        // Idempotent conflict resolution for favourites
        if (item.type === 'add_favourite' && e.code === 'duplicate') {
          await removeQueueItem(item.id);
          synced += 1;
          continue;
        }
        if (item.type === 'remove_favourite' && e.code === 'not_found') {
          await removeQueueItem(item.id);
          synced += 1;
          continue;
        }

        // Permanent domain/security conflicts (e.g. zone cooldown or permission denial)
        const isZoneCooldown = e.code === 'rate_limited' && e.field === 'zone_cooldown';
        if (PERMANENT_CODES.has(e.code) || isZoneCooldown) {
          await updateQueueItem(item.id, {
            status: 'conflict',
            lastError: isZoneCooldown ? 'zone_cooldown' : e.code,
          });
          conflicts += 1;
          continue;
        }

        // Transient network / timeout / hourly rate-limit -> exponential backoff retry
        const nextRetry = (item.retryCount || 0) + 1;
        if (nextRetry >= MAX_RETRIES) {
          await updateQueueItem(item.id, {
            status: 'failed',
            retryCount: nextRetry,
            lastError: e.code,
          });
          conflicts += 1;
        } else {
          await updateQueueItem(item.id, {
            status: 'pending',
            retryCount: nextRetry,
            nextRetryAt: nowMs + backoffMs(nextRetry),
            lastError: e.code,
          });
        }
      }
    }

    const after = await getSyncQueue(userId);
    const pending = after.filter((x) => x.status === 'pending').length;
    return { synced, conflicts, pending, skipped: false };
  })().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
}
