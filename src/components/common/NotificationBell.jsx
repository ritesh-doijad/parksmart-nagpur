import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  ClipboardList,
  Handshake,
  Info,
  MessageSquareWarning,
  Radio,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useNotifications } from '../../hooks/useNotifications';
import { sendTestNotification } from '../../services/authService';
import { notificationText } from '../../pages/driver/NotificationsPage';
import { safeInternalPath } from '../../utils/url';
import { formatDateTime, cn } from '../../utils/format';

export function notificationIcon(kind) {
  switch (kind) {
    case 'submission_status':
    case 'submission_pending_admin':
      return ClipboardList;
    case 'complaint_update':
    case 'zone_complaint':
    case 'complaint_new_admin':
      return MessageSquareWarning;
    case 'claim_decision':
    case 'parking_offer_received':
    case 'parking_offer_accepted':
    case 'parking_request_new':
      return Handshake;
    case 'saved_lane_status':
    case 'zone_closed':
      return Radio;
    case 'high_full_reports':
    case 'data_conflict_escalated':
      return AlertTriangle;
    case 'welcome':
    case 'report_thanks':
      return Sparkles;
    default:
      return Info;
  }
}

/**
 * Interactive notification bell:
 * - Shows 99+ capped unread badge (hidden at 0)
 * - Laptop: 380px dropdown (max-h 480px); Mobile: full-screen sheet
 * - Keyboard accessible (Esc closes), aria-live="polite"
 */
export default function NotificationBell() {
  const { t, i18n } = useTranslation();
  const { user, role } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('all'); // 'all' | 'unread'
  const wrapRef = useRef(null);

  const userId = user && role ? user.id : null;
  const { items, unreadCount, loading, error, pulse, reload, markRead, markAllRead, removeNotification } = useNotifications(userId, {
    pageSize: 20,
    onNew: () => toast.info('notif.newAlert'),
  });

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onClickOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [open]);

  if (!userId) return null;

  const visible = tab === 'unread' ? items.filter((n) => !n.read_at) : items;
  const badgeText = unreadCount > 99 ? '99+' : String(unreadCount);

  const openItem = async (n) => {
    if (!n.read_at) await markRead(n.id).catch(() => {});
    setOpen(false);
    navigate(safeInternalPath(n.link, '/notifications'));
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={t('nav.notificationsCount', { count: unreadCount })}
        className={cn(
          'relative flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft transition hover:bg-[#E6F4F0] hover:text-[#0F5C4D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal',
          pulse && 'animate-bounce text-[#0F5C4D]',
        )}
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="absolute right-1 top-1 min-w-[18px] rounded-full bg-danger px-1 text-center text-[10px] font-bold leading-[18px] text-white tabular-nums">
            {badgeText}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={t('nav.notifications')}
          aria-live="polite"
          className="fixed inset-0 z-[1100] flex flex-col bg-white sm:absolute sm:inset-auto sm:right-0 sm:top-12 sm:max-h-[480px] sm:w-[380px] sm:rounded-2xl sm:border sm:border-[#E5E9E7] sm:shadow-lift"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#E5E9E7] px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-[#0F1F1A]">{t('nav.notifications')}</h2>
              {unreadCount > 0 ? (
                <span className="rounded-full bg-[#E6F4F0] px-2 py-0.5 text-[11px] font-bold text-[#0F5C4D] tabular-nums">{badgeText}</span>
              ) : null}
            </div>
            <div className="flex items-center gap-1">
              {unreadCount > 0 ? (
                <button
                  type="button"
                  onClick={() => markAllRead().catch(() => toast.error('errors.unknown'))}
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#0F5C4D] hover:bg-[#E6F4F0]"
                >
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('notif.markAllRead')}
                </button>
              ) : null}
              <Link
                to="/settings/notifications"
                onClick={() => setOpen(false)}
                aria-label={t('notif.preferencesTitle')}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5F6F69] hover:bg-[#E6F4F0] hover:text-[#0F5C4D]"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t('common.close')}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5F6F69] hover:bg-[#F6F8F7] sm:hidden"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* All / Unread tabs */}
          <div className="flex gap-1 border-b border-[#E5E9E7] px-4 py-2">
            {['all', 'unread'].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={cn(
                  'h-7 rounded-lg px-3 text-xs font-semibold transition',
                  tab === k ? 'bg-[#0F5C4D] text-white' : 'text-[#5F6F69] hover:bg-[#F6F8F7]',
                )}
              >
                {k === 'all' ? t('notif.tabAll') : t('notif.tabUnread')}
              </button>
            ))}
            {import.meta.env.DEV ? (
              <button
                type="button"
                onClick={() => sendTestNotification().then(reload).catch(() => toast.error('errors.unknown'))}
                className="ml-auto h-7 rounded-lg border border-[#E5E9E7] px-2 text-[11px] font-semibold text-[#5F6F69] hover:text-[#0F5C4D]"
              >
                + Test
              </button>
            ) : null}
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto p-2">
            {loading ? (
              <div className="space-y-2 p-2">
                <div className="h-14 animate-pulse rounded-xl bg-surface-line/50" />
                <div className="h-14 animate-pulse rounded-xl bg-surface-line/50" />
              </div>
            ) : error ? (
              <div className="p-4 text-center text-xs text-danger">
                <p>{t('errors.loadFailed')}</p>
                <button type="button" onClick={reload} className="mt-2 font-semibold text-[#0F5C4D] hover:underline">
                  {t('common.retry')}
                </button>
              </div>
            ) : visible.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
                <Bell className="h-8 w-8 text-[#94A3B8]" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-[#0F1F1A]">{t('notif.caughtUp')}</p>
              </div>
            ) : (
              <ul className="space-y-1">
                {visible.map((n) => {
                  const Icon = notificationIcon(n.kind);
                  return (
                    <li
                      key={n.id}
                      className={cn(
                        'group flex items-start gap-2.5 rounded-xl p-2.5 transition hover:bg-[#F6F8F7]',
                        !n.read_at && 'bg-[#E6F4F0]/50',
                      )}
                    >
                      <button type="button" onClick={() => openItem(n)} className="flex min-w-0 flex-1 items-start gap-2.5 text-left">
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E6F4F0] text-[#0F5C4D]">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            {!n.read_at ? <span className="h-2 w-2 shrink-0 rounded-full bg-[#0F5C4D]" aria-hidden="true" /> : null}
                            <span className="block text-xs font-medium leading-snug text-[#0F1F1A]">{notificationText(t, n)}</span>
                          </span>
                          <span className="mt-0.5 block text-[11px] text-[#5F6F69]">{formatDateTime(n.created_at, i18n.language)}</span>
                        </span>
                      </button>
                      <div className="flex shrink-0 gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                        {!n.read_at ? (
                          <button
                            type="button"
                            onClick={() => markRead(n.id).catch(() => toast.error('errors.unknown'))}
                            aria-label={t('notif.markRead')}
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#5F6F69] hover:bg-white hover:text-[#0F5C4D]"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => removeNotification(n.id).catch(() => toast.error('errors.unknown'))}
                          aria-label={t('notif.delete')}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#5F6F69] hover:bg-white hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Footer */}
          <div className="border-t border-[#E5E9E7] px-4 py-2.5 text-center">
            <Link to="/notifications" onClick={() => setOpen(false)} className="text-xs font-semibold text-[#0F5C4D] hover:underline">
              {t('notif.viewAll')}
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
