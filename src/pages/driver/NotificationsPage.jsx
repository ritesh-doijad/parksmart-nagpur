import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Check, CheckCheck, Settings, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useNotifications } from '../../hooks/useNotifications';
import { sendTestNotification } from '../../services/authService';
import { Button, EmptyState, ErrorState, PageHeader, SkeletonList } from '../../components/common/ui';
import { notificationIcon } from '../../components/common/NotificationBell';
import { formatDateTime, cn } from '../../utils/format';
import { safeInternalPath } from '../../utils/url';

/** Translates a notification from its kind + params (never stored HTML). */
export function notificationText(t, n) {
  const p = n.params || {};
  switch (n.kind) {
    case 'submission_status':
      return t(`notif.submission.${p.status}`, { lane: p.lane || '' });
    case 'submission_pending_admin':
      return t('notif.submissionPendingAdmin', { lane: p.lane || '' });
    case 'claim_decision':
      return t(`notif.claim.${p.status}`, { lane: p.lane || '' });
    case 'complaint_update':
      return t(`notif.complaint.${p.status}`);
    case 'complaint_new_admin':
      return t('notif.complaintNewAdmin', { category: t(`complaint.categories.${p.category}`) });
    case 'role_changed':
      return t('notif.roleChanged', { role: t(`roles.${p.role}`) });
    case 'zone_complaint':
      return t('notif.zoneComplaint', { category: t(`complaint.categories.${p.category}`) });
    case 'saved_lane_status':
      return t('notif.savedLaneStatus', { lane: p.lane || '', status: t(`avail.${p.status}`) });
    case 'high_full_reports':
      return t('notif.highFullReports', { lane: p.lane || '', count: p.count || 3 });
    case 'parking_request_new':
      return t('notif.parkingRequestNew', { area: p.area || '' });
    case 'parking_offer_received':
      return t('notif.parkingOfferReceived', { area: p.area || '' });
    case 'parking_offer_accepted':
      return t('notif.parkingOfferAccepted', { area: p.area || '' });
    case 'data_conflict_escalated':
      return t('notif.dataConflictEscalated');
    case 'test_notification':
      return t('notif.testMessage', { at: p.at || '' });
    case 'welcome':
      return t('notif.welcome');
    default:
      return t('notif.generic');
  }
}

export default function NotificationsPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const toast = useToast();
  const [filter, setFilter] = useState('all'); // 'all' | 'unread'
  const { items, unreadCount, loading, error, hasMore, reload, loadMore, markRead, markAllRead, removeNotification } = useNotifications(user?.id);

  const visible = filter === 'unread' ? items.filter((n) => !n.read_at) : items;

  return (
    <div className="mx-auto max-w-3xl px-4 py-5">
      <PageHeader
        icon={Bell}
        title={t('nav.notifications')}
        actions={
          <div className="flex flex-wrap gap-2">
            {import.meta.env.DEV ? (
              <Button variant="outline" size="sm" onClick={() => sendTestNotification().then(reload).catch(() => toast.error('errors.unknown'))}>
                + Test
              </Button>
            ) : null}
            <Link
              to="/settings/notifications"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-surface-line bg-white px-3 text-sm font-semibold text-ink hover:border-brand-teal"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              {t('notif.preferencesTitle')}
            </Link>
            {unreadCount > 0 ? (
              <Button variant="outline" size="sm" icon={CheckCheck} onClick={() => markAllRead().catch(() => toast.error('errors.unknown'))}>
                {t('notif.markAllRead')}
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="mb-4 flex gap-2">
        {['all', 'unread'].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={cn(
              'h-9 rounded-full border px-3.5 text-xs font-semibold transition',
              filter === k ? 'border-[#0F5C4D] bg-[#0F5C4D] text-white' : 'border-[#E5E9E7] bg-white text-[#5F6F69]',
            )}
          >
            {k === 'all' ? t('notif.tabAll') : `${t('notif.tabUnread')} (${unreadCount})`}
          </button>
        ))}
      </div>

      {loading ? <SkeletonList rows={3} /> : null}
      {error ? <ErrorState error={error} onRetry={reload} /> : null}
      {!loading && !error && visible.length === 0 ? <EmptyState icon={Bell} title={t('notif.caughtUp')} /> : null}

      <ul className="space-y-2">
        {visible.map((n) => {
          const Icon = notificationIcon(n.kind);
          return (
            <li
              key={n.id}
              className={cn(
                'flex items-start gap-3 rounded-2xl border bg-white px-4 py-3 shadow-card transition hover:border-brand-teal',
                n.read_at ? 'border-surface-line/70' : 'border-brand-teal/50 bg-brand-mint/25',
              )}
            >
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E6F4F0] text-[#0F5C4D]">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <Link
                to={safeInternalPath(n.link, '/notifications')}
                onClick={() => {
                  if (!n.read_at) markRead(n.id).catch(() => {});
                }}
                className="min-w-0 flex-1"
              >
                <p className="text-sm font-medium text-ink">{notificationText(t, n)}</p>
                <p className="mt-1 text-xs text-ink-muted">{formatDateTime(n.created_at, i18n.language)}</p>
              </Link>
              <div className="flex shrink-0 gap-1">
                {!n.read_at ? (
                  <button
                    type="button"
                    onClick={() => markRead(n.id).catch(() => toast.error('errors.unknown'))}
                    aria-label={t('notif.markRead')}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-bg hover:text-[#0F5C4D]"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => removeNotification(n.id).catch(() => toast.error('errors.unknown'))}
                  aria-label={t('notif.delete')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-bg hover:text-danger"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {hasMore ? (
        <div className="mt-4 text-center">
          <Button variant="outline" size="sm" onClick={loadMore}>
            {t('notif.loadMore')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
