import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchPublicZones, fetchZoneStatus, subscribeToZoneChanges } from '../services/parkingService';
import { getSyncMeta } from '../offline/db';
import { logError } from '../utils/errorHandler';
import { useOnlineStatus } from './useOnlineStatus';

const POLL_MS = 60000;

/**
 * Approved zones + live status. Realtime when available, with a polling
 * fallback, IndexedDB cache support, last-updated timestamps, and automatic
 * refresh after reconnecting or pending-sync completion.
 */
export function useZones() {
  const [zones, setZones] = useState([]);
  const [statusById, setStatusById] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [realtime, setRealtime] = useState('connecting');
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [fromCache, setFromCache] = useState(false);
  const online = useOnlineStatus();
  const debounce = useRef(null);

  const syncTimestamps = useCallback(async (usedCache) => {
    setFromCache(usedCache);
    if (!usedCache) {
      setLastUpdatedAt(new Date().toISOString());
      return;
    }
    const meta = await getSyncMeta().catch(() => ({ zonesLastSync: null, statusesLastSync: null }));
    setLastUpdatedAt(meta.statusesLastSync || meta.zonesLastSync || null);
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const next = await fetchZoneStatus(null);
      setStatusById(next);
      await syncTimestamps(!online);
    } catch (err) {
      logError('zone status', err);
    }
  }, [online, syncTimestamps]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [z, s] = await Promise.all([fetchPublicZones(), fetchZoneStatus(null)]);
      setZones(z);
      setStatusById(s);
      await syncTimestamps(!online);
    } catch (err) {
      logError('zones', err);
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [online, syncTimestamps]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const unsubscribe = subscribeToZoneChanges(
      () => {
        clearTimeout(debounce.current);
        debounce.current = setTimeout(() => {
          fetchPublicZones().then(setZones).catch(() => {});
          refreshStatus();
        }, 800);
      },
      (s) =>
        setRealtime(
          !online
            ? 'offline'
            : s === 'DEMO'
              ? 'demo'
              : s === 'SUBSCRIBED'
                ? 'live'
                : s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED'
                  ? 'offline'
                  : 'connecting',
        ),
    );
    const timer = setInterval(() => {
      if (online) refreshStatus();
    }, POLL_MS);
    const onSynced = () => refreshStatus();
    window.addEventListener('parksmart:synced', onSynced);
    return () => {
      unsubscribe();
      clearInterval(timer);
      clearTimeout(debounce.current);
      window.removeEventListener('parksmart:synced', onSynced);
    };
  }, [online, refreshStatus]);

  useEffect(() => {
    if (online) load();
    else setRealtime('offline');
  }, [online, load]);

  return {
    zones,
    statusById,
    loading,
    error,
    reload: load,
    refreshStatus,
    realtime: online ? realtime : 'offline',
    lastUpdatedAt,
    fromCache: fromCache || !online,
  };
}
