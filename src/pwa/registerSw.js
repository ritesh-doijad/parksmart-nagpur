import { Workbox } from 'workbox-window';

/**
 * Registers the Workbox service worker in production/preview browser builds
 * without using any inline script in index.html.
 */
export function registerServiceWorker({ onNeedRefresh, onOfflineReady, onError } = {}) {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  if (import.meta.env?.MODE === 'test' || import.meta.env?.DEV) return null;

  const wb = new Workbox('/sw.js', { scope: '/' });

  wb.addEventListener('waiting', () => {
    onNeedRefresh?.(() => {
      wb.addEventListener('controlling', () => {
        window.location.reload();
      });
      wb.messageSkipWaiting();
    });
  });

  wb.addEventListener('installed', (event) => {
    if (!event.isUpdate) onOfflineReady?.();
  });

  wb.register().catch((err) => onError?.(err));

  const checkForUpdates = () => {
    if (navigator.onLine !== false) wb.update().catch(() => {});
  };
  const timer = window.setInterval(checkForUpdates, 60 * 60 * 1000);
  window.addEventListener('online', checkForUpdates);

  return () => {
    window.clearInterval(timer);
    window.removeEventListener('online', checkForUpdates);
  };
}
