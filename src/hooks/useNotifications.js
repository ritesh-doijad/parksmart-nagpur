import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteNotification,
  fetchNotifications,
  markNotificationsRead,
  subscribeToNotifications,
} from '../services/authService';
import { logError } from '../utils/errorHandler';

const CHANNEL_NAME = 'parksmart-notifications';
const POLL_MS = 30000;

function playChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  } catch {
    /* ignore audio restrictions */
  }
}

/**
 * Manages notifications for a signed-in user:
 * - Realtime subscription + 30s visibility-aware polling fallback
 * - Optimistic mark-read & delete with automatic rollback on failure
 * - Cross-tab synchronization via BroadcastChannel
 */
export function useNotifications(
  userId,
  {
    pageSize = 20,
    onNew,
    soundEnabled = false,
    fetchFn = fetchNotifications,
    markReadFn = markNotificationsRead,
    deleteFn = deleteNotification,
    subscribeFn = subscribeToNotifications,
  } = {},
) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(Boolean(userId));
  const [error, setError] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [pulse, setPulse] = useState(false);
  const channelRef = useRef(null);
  const onNewRef = useRef(onNew);
  onNewRef.current = onNew;

  const broadcast = useCallback((msg) => {
    try {
      channelRef.current?.postMessage(msg);
    } catch {
      /* ignore */
    }
  }, []);

  const load = useCallback(
    async ({ offset = 0, append = false } = {}) => {
      if (!userId) {
        setItems([]);
        setLoading(false);
        setHasMore(false);
        return;
      }
      if (!append) setLoading(true);
      setError(null);
      try {
        const rows = (await fetchFn(userId, { limit: pageSize, offset })) || [];
        setHasMore(rows.length === pageSize);
        setItems((prev) => (append ? [...prev, ...rows.filter((r) => !prev.some((p) => p.id === r.id))] : rows));
      } catch (err) {
        logError('notifications', err);
        setError(err);
      } finally {
        setLoading(false);
      }
    },
    [userId, pageSize, fetchFn],
  );

  useEffect(() => {
    load();
  }, [load]);

  // Cross-tab BroadcastChannel sync
  useEffect(() => {
    if (!userId || typeof BroadcastChannel === 'undefined') return undefined;
    const ch = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = ch;
    ch.onmessage = (e) => {
      if (e.data?.userId !== userId) return;
      if (e.data.type === 'sync') load();
    };
    return () => {
      ch.close();
      channelRef.current = null;
    };
  }, [userId, load]);

  // Realtime subscription + visibility-aware polling fallback
  useEffect(() => {
    if (!userId) return undefined;
    let unsubscribe = () => {};
    let retryTimer;
    let backoff = 2000;
    let active = true;

    const connect = () => {
      try {
        unsubscribe = subscribeFn(userId, (row) => {
          if (!active || !row) return;
          setItems((prev) => (prev.some((x) => x.id === row.id) ? prev : [row, ...prev]));
          setPulse(true);
          setTimeout(() => active && setPulse(false), 1200);
          if (soundEnabled) playChime();
          onNewRef.current?.(row);
        });
      } catch (err) {
        logError('notifications realtime', err);
        retryTimer = setTimeout(() => {
          backoff = Math.min(backoff * 2, 30000);
          if (active) connect();
        }, backoff);
      }
    };
    connect();

    const pollId = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        load();
      }
    }, POLL_MS);

    const onFocus = () => load();
    window.addEventListener('focus', onFocus);

    return () => {
      active = false;
      clearTimeout(retryTimer);
      clearInterval(pollId);
      window.removeEventListener('focus', onFocus);
      try {
        unsubscribe?.();
      } catch {
        /* ignore */
      }
    };
  }, [userId, soundEnabled, load, subscribeFn]);

  const unreadCount = useMemo(() => items.filter((n) => !n.read_at).length, [items]);

  const markRead = useCallback(
    async (id) => {
      if (!userId) return;
      const snapshot = items;
      const nowIso = new Date().toISOString();
      setItems((prev) => prev.map((n) => (n.id === id && !n.read_at ? { ...n, read_at: nowIso } : n)));
      try {
        await markReadFn(userId, [id]);
        broadcast({ type: 'sync', userId });
      } catch (err) {
        setItems(snapshot);
        throw err;
      }
    },
    [userId, items, markReadFn, broadcast],
  );

  const markAllRead = useCallback(async () => {
    if (!userId) return;
    const snapshot = items;
    const nowIso = new Date().toISOString();
    setItems((prev) => prev.map((n) => (n.read_at ? n : { ...n, read_at: nowIso })));
    try {
      await markReadFn(userId, null);
      broadcast({ type: 'sync', userId });
    } catch (err) {
      setItems(snapshot);
      throw err;
    }
  }, [userId, items, markReadFn, broadcast]);

  const removeNotification = useCallback(
    async (id) => {
      if (!userId) return;
      const snapshot = items;
      setItems((prev) => prev.filter((n) => n.id !== id));
      try {
        await deleteFn(userId, id);
        broadcast({ type: 'sync', userId });
      } catch (err) {
        setItems(snapshot);
        throw err;
      }
    },
    [userId, items, deleteFn, broadcast],
  );

  const loadMore = useCallback(() => load({ offset: items.length, append: true }), [load, items.length]);

  return {
    items,
    unreadCount,
    loading,
    error,
    hasMore,
    pulse,
    reload: () => load(),
    loadMore,
    markRead,
    markAllRead,
    removeNotification,
  };
}
