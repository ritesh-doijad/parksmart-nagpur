import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { getSyncMeta, getSyncQueue, removeQueueItem, updateQueueItem } from '../offline/db';
import { processSyncQueue } from '../offline/syncEngine';
import { addFavourite, removeFavourite, reportAvailability } from '../services/parkingService';
import { registerServiceWorker } from '../pwa/registerSw';
import { countCachedMapTiles, prefetchCoreNagpurTiles } from '../pwa/mapTiles';

const OfflineContext = createContext(null);

const DEFAULT_OFFLINE_STATE = {
  online: true,
  swReady: false,
  updateAvailable: false,
  applySwUpdate: () => {},
  canInstall: false,
  isInstalled: false,
  promptInstall: async () => false,
  zonesLastSync: null,
  statusesLastSync: null,
  queueItems: [],
  pendingCount: 0,
  conflictCount: 0,
  syncing: false,
  lastSyncedAt: null,
  syncNow: async () => ({ synced: 0, conflicts: 0, pending: 0 }),
  refreshQueue: async () => {},
  refreshMeta: async () => {},
  retryQueueItem: async () => {},
  dismissQueueItem: async () => {},
  hasPendingReportForZone: () => false,
  tilesCachedCount: 0,
  downloadingTiles: false,
  downloadProgress: null,
  downloadNagpurMap: async () => 0,
};

function isStandaloneMode() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.matchMedia?.('(display-mode: standalone)').matches || window.navigator?.standalone === true);
}

export function OfflineProvider({ children }) {
  const online = useOnlineStatus();
  const { user, configured } = useAuth();
  const toast = useToast();
  const userId = user?.id ?? null;

  const [swReady, setSwReady] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const applyUpdateRef = useRef(() => {});

  const [installPromptEvent, setInstallPromptEvent] = useState(null);
  const [isInstalled, setIsInstalled] = useState(isStandaloneMode);

  const [meta, setMeta] = useState({ zonesLastSync: null, statusesLastSync: null });
  const [queueItems, setQueueItems] = useState([]);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const [tilesCachedCount, setTilesCachedCount] = useState(0);
  const [downloadingTiles, setDownloadingTiles] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(null);

  const prevOnlineRef = useRef(online);

  const refreshMeta = useCallback(async () => {
    const next = await getSyncMeta().catch(() => ({ zonesLastSync: null, statusesLastSync: null }));
    setMeta(next);
  }, []);

  const refreshQueue = useCallback(async () => {
    if (!userId) {
      setQueueItems([]);
      return [];
    }
    const items = await getSyncQueue(userId).catch(() => []);
    setQueueItems(items);
    return items;
  }, [userId]);

  useEffect(() => {
    const cleanup = registerServiceWorker({
      onNeedRefresh: (applyFn) => {
        applyUpdateRef.current = applyFn;
        setUpdateAvailable(true);
      },
      onOfflineReady: () => {
        setSwReady(true);
      },
    });
    return () => cleanup?.();
  }, []);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    const onInstalled = () => {
      setInstallPromptEvent(null);
      setIsInstalled(true);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    refreshMeta();
    countCachedMapTiles().then(setTilesCachedCount).catch(() => {});
  }, [refreshMeta]);

  useEffect(() => {
    refreshQueue();
  }, [refreshQueue]);

  const syncNow = useCallback(
    async ({ silent = false } = {}) => {
      if (!userId || !configured || !online) return { synced: 0, conflicts: 0, pending: 0, skipped: true };
      setSyncing(true);
      try {
        const res = await processSyncQueue({
          userId,
          online,
          executors: { reportAvailability, addFavourite, removeFavourite },
        });
        await refreshQueue();
        await refreshMeta();
        if (res.synced > 0) {
          setLastSyncedAt(new Date().toISOString());
          if (!silent) toast.success('offline.syncedToast', { count: res.synced });
          window.dispatchEvent(new CustomEvent('parksmart:synced', { detail: res }));
        }
        if (res.conflicts > 0 && !silent) {
          toast.error('offline.syncConflictToast');
        }
        return res;
      } finally {
        setSyncing(false);
      }
    },
    [userId, configured, online, refreshQueue, refreshMeta, toast],
  );

  // Automatic sync when reconnecting or returning to tab online
  useEffect(() => {
    const wasOffline = !prevOnlineRef.current;
    prevOnlineRef.current = online;
    if (online && userId && configured) {
      syncNow({ silent: !wasOffline && queueItems.length === 0 });
    }
  }, [online, userId, configured, syncNow, queueItems.length]);

  useEffect(() => {
    if (!online || !userId || !configured) return undefined;
    const onVisible = () => {
      if (document.visibilityState === 'visible') syncNow({ silent: true });
    };
    const timer = window.setInterval(() => {
      if (queueItems.some((x) => x.status === 'pending')) syncNow({ silent: true });
    }, 30000);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [online, userId, configured, syncNow, queueItems]);

  const retryQueueItem = useCallback(
    async (id) => {
      await updateQueueItem(id, { status: 'pending', nextRetryAt: 0, retryCount: 0, lastError: null });
      await refreshQueue();
      return syncNow();
    },
    [refreshQueue, syncNow],
  );

  const dismissQueueItem = useCallback(
    async (id) => {
      await removeQueueItem(id);
      await refreshQueue();
    },
    [refreshQueue],
  );

  const promptInstall = useCallback(async () => {
    if (!installPromptEvent) return false;
    installPromptEvent.prompt();
    const choice = await installPromptEvent.userChoice.catch(() => ({ outcome: 'dismissed' }));
    if (choice?.outcome === 'accepted') setInstallPromptEvent(null);
    return choice?.outcome === 'accepted';
  }, [installPromptEvent]);

  const downloadNagpurMap = useCallback(async () => {
    if (!online || downloadingTiles) return tilesCachedCount;
    setDownloadingTiles(true);
    setDownloadProgress({ done: 0, total: 1 });
    try {
      const count = await prefetchCoreNagpurTiles({
        onProgress: (done, total) => setDownloadProgress({ done, total }),
      });
      setTilesCachedCount(count);
      toast.success('offline.mapSavedToast');
      return count;
    } finally {
      setDownloadingTiles(false);
    }
  }, [online, downloadingTiles, tilesCachedCount, toast]);

  const value = useMemo(() => {
    const pendingCount = queueItems.filter((x) => x.status === 'pending' || x.status === 'syncing').length;
    const conflictCount = queueItems.filter((x) => x.status === 'conflict' || x.status === 'failed').length;
    return {
      online,
      swReady,
      updateAvailable,
      applySwUpdate: () => applyUpdateRef.current?.(),
      canInstall: Boolean(installPromptEvent) && !isInstalled,
      isInstalled,
      promptInstall,
      zonesLastSync: meta.zonesLastSync,
      statusesLastSync: meta.statusesLastSync,
      queueItems,
      pendingCount,
      conflictCount,
      syncing,
      lastSyncedAt,
      syncNow,
      refreshQueue,
      refreshMeta,
      retryQueueItem,
      dismissQueueItem,
      hasPendingReportForZone: (zoneId) => queueItems.some((x) => x.type === 'report_availability' && x.payload?.zoneId === zoneId && (x.status === 'pending' || x.status === 'syncing')),
      tilesCachedCount,
      downloadingTiles,
      downloadProgress,
      downloadNagpurMap,
    };
  }, [
    online,
    swReady,
    updateAvailable,
    installPromptEvent,
    isInstalled,
    promptInstall,
    meta,
    queueItems,
    syncing,
    lastSyncedAt,
    syncNow,
    refreshQueue,
    refreshMeta,
    retryQueueItem,
    dismissQueueItem,
    tilesCachedCount,
    downloadingTiles,
    downloadProgress,
    downloadNagpurMap,
  ]);

  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>;
}

export function useOffline() {
  return useContext(OfflineContext) || DEFAULT_OFFLINE_STATE;
}
