import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock3, FlaskConical, RefreshCw, ShieldAlert, Trash2, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useOffline } from '../../context/OfflineContext';
import { isSupabaseConfigured, privilegedKeyDetected } from '../../services/supabaseClient';
import { formatDateTime } from '../../utils/format';
import { errorMessageKey } from '../../utils/errorHandler';
import { Badge, Button, Modal } from './ui';

export function SyncQueueModal({ open, onClose }) {
  const { t, i18n } = useTranslation();
  const { online, queueItems, syncing, syncNow, retryQueueItem, dismissQueueItem } = useOffline();

  return (
    <Modal open={open} onClose={onClose} title={t('offline.queueTitle')} size="md">
      <div className="space-y-3">
        <p className="text-xs text-ink-muted">{t('offline.queueSubtitle')}</p>
        {queueItems.length === 0 ? (
          <p className="rounded-xl bg-surface-bg p-4 text-center text-sm text-ink-muted">{t('offline.queueEmpty')}</p>
        ) : (
          <ul className="space-y-2.5">
            {queueItems.map((item) => {
              const isConflict = item.status === 'conflict' || item.status === 'failed';
              const actionLabel =
                item.type === 'report_availability'
                  ? `${t('zone.reportAvailability')}: ${t(`avail.${item.payload?.status || 'unknown'}`)}`
                  : item.type === 'add_favourite'
                    ? t('fav.add')
                    : t('fav.remove');
              const errKey =
                item.lastError === 'expired_offline'
                  ? 'offline.expiredQueued'
                  : item.lastError === 'zone_cooldown'
                    ? 'errors.reportCooldown'
                    : item.lastError
                      ? errorMessageKey({ code: item.lastError })
                      : null;
              return (
                <li key={item.id} className="rounded-xl border border-surface-line bg-white p-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{item.label || actionLabel}</p>
                      <p className="text-xs text-ink-muted">
                        {actionLabel} · {formatDateTime(item.clientCreatedAt, i18n.language)}
                      </p>
                    </div>
                    <Badge tone={isConflict ? 'danger' : 'warn'}>
                      {isConflict ? t('offline.statusConflict') : t('offline.statusPending')}
                    </Badge>
                  </div>
                  {errKey ? <p className="mt-1.5 text-xs font-medium text-danger">{t(errKey)}</p> : null}
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {online ? (
                      <Button size="sm" variant="outline" icon={RefreshCw} loading={syncing} onClick={() => retryQueueItem(item.id)}>
                        {t('common.retry')}
                      </Button>
                    ) : null}
                    <Button size="sm" variant="ghost" icon={Trash2} onClick={() => dismissQueueItem(item.id)}>
                      {t('offline.discard')}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {online && queueItems.some((x) => x.status === 'pending') ? (
          <Button className="w-full" icon={RefreshCw} loading={syncing} onClick={() => syncNow()}>
            {t('offline.syncNow')}
          </Button>
        ) : null}
      </div>
    </Modal>
  );
}

export function OfflineBanner() {
  const { t, i18n } = useTranslation();
  const { online, pendingCount, conflictCount, syncing, zonesLastSync, statusesLastSync, syncNow } = useOffline();
  const [queueOpen, setQueueOpen] = useState(false);

  const lastSync = statusesLastSync || zonesLastSync;
  const hasQueue = pendingCount > 0 || conflictCount > 0;
  if (online && !hasQueue && !syncing) return null;

  return (
    <>
      <div
        role="status"
        className={
          !online
            ? 'flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-warn-soft px-3 py-1.5 text-center text-xs font-semibold text-warn'
            : conflictCount > 0
              ? 'flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-danger-soft px-3 py-1.5 text-center text-xs font-semibold text-danger'
              : 'flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-brand-mint px-3 py-1.5 text-center text-xs font-semibold text-brand-deep'
        }
      >
        {!online ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t('errors.offlineBanner')}
            </span>
            {lastSync ? (
              <span className="inline-flex items-center gap-1 font-medium text-ink-soft">
                <Clock3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {t('offline.lastUpdated', { time: formatDateTime(lastSync, i18n.language) })}
              </span>
            ) : null}
          </>
        ) : syncing ? (
          <span className="inline-flex items-center gap-1.5">
            <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            {t('offline.syncingNow')}
          </span>
        ) : conflictCount > 0 ? (
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            {t('offline.conflictCount', { count: conflictCount })}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t('offline.pendingCount', { count: pendingCount })}
          </span>
        )}

        {hasQueue ? (
          <span className="inline-flex items-center gap-2">
            <button type="button" onClick={() => setQueueOpen(true)} className="underline underline-offset-2 hover:opacity-80">
              {t('offline.viewQueue', { count: pendingCount + conflictCount })}
            </button>
            {online && pendingCount > 0 && !syncing ? (
              <button type="button" onClick={() => syncNow()} className="rounded-md bg-white/80 px-2 py-0.5 text-[11px] font-bold text-brand-deep hover:bg-white">
                {t('offline.syncNow')}
              </button>
            ) : null}
          </span>
        ) : null}
      </div>
      <SyncQueueModal open={queueOpen} onClose={() => setQueueOpen(false)} />
    </>
  );
}

export function UpdateBanner() {
  const { t } = useTranslation();
  const { updateAvailable, applySwUpdate } = useOffline();
  if (!updateAvailable) return null;
  return (
    <div role="status" className="flex flex-wrap items-center justify-center gap-2 bg-brand-deep px-3 py-1.5 text-center text-xs font-semibold text-white">
      <span>{t('pwa.updateReady')}</span>
      <button type="button" onClick={applySwUpdate} className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-brand-deep hover:bg-brand-mint">
        {t('pwa.updateAction')}
      </button>
    </div>
  );
}

/** Explicit notice shown on server-dependent forms when offline. */
export function OfflineActionNotice({ messageKey = 'offline.serverRequired' }) {
  const { t } = useTranslation();
  const { online } = useOffline();
  if (online) return null;
  return (
    <div role="status" className="flex items-start gap-2 rounded-xl border border-warn/30 bg-warn-soft/80 px-3.5 py-2.5 text-xs font-medium text-ink">
      <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
      <span>{t(messageKey)}</span>
    </div>
  );
}

/** Shown when the app runs without a Supabase project: read-only DEMO DATA preview. */
export function ConfigBanner() {
  const { t } = useTranslation();
  if (privilegedKeyDetected) {
    return (
      <div role="alert" className="flex items-center justify-center gap-2 bg-danger px-3 py-2 text-center text-xs font-semibold text-white">
        <ShieldAlert className="h-4 w-4" aria-hidden="true" />
        {t('demo.privilegedKey')}
      </div>
    );
  }
  if (isSupabaseConfigured) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-[#EEF2FF] px-3 py-1.5 text-center text-xs font-semibold text-[#3730A3]">
      <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{t('demo.notConfigured')}</span>
    </div>
  );
}
