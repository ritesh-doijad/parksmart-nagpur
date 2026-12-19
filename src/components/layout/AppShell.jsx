import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Bell, LogOut, UserRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import LanguageSelector from '../common/LanguageSelector';
import { ConfigBanner, OfflineBanner } from '../common/Banners';
import VoiceAssistant from '../voice/VoiceAssistant';
import { bottomNavFor, headerNavFor } from './navigation';
import { cn } from '../../utils/format';
import { fetchNotifications, subscribeToNotifications } from '../../services/authService';
import { Z_INDEX } from '../../constants/zIndex';
import { logError } from '../../utils/errorHandler';

function useUnreadCount(userId) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    const load = () =>
      fetchNotifications(userId)
        .then((rows) => active && setCount((rows || []).filter((n) => !n.read_at).length))
        .catch((e) => logError('notifications', e));
    load();
    let unsubscribe = () => {};
    try {
      unsubscribe = subscribeToNotifications(userId, () => load());
    } catch (e) {
      logError('notifications realtime', e);
    }
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener('focus', onFocus);
    };
  }, [userId]);
  return count;
}

export function Logo({ compact = false }) {
  return (
    <span className="flex items-center gap-2">
      <img src="/favicon.svg" alt="" className="h-8 w-8" width="32" height="32" />
      <span className={cn('leading-tight', compact && 'hidden xs:block')}>
        <span className="block text-[15px] font-extrabold text-brand-deep">ParkSmart</span>
        <span className="block text-[11px] font-semibold uppercase tracking-wider text-brand">Nagpur</span>
      </span>
    </span>
  );
}

export default function AppShell() {
  const { t } = useTranslation();
  const { user, role, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const unread = useUnreadCount(user && role ? user.id : null);
  const bottom = bottomNavFor(role);
  const links = headerNavFor(role);

  const handleSignOut = async () => {
    await signOut().catch(() => {});
    navigate('/', { replace: true });
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        style={{ zIndex: Z_INDEX.SKIP_LINK }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:shadow-lift"
      >
        {t('common.skipToContent')}
      </a>
      <ConfigBanner />
      <OfflineBanner />
      <header style={{ zIndex: Z_INDEX.NAVBAR }} className="sticky top-0 border-b border-surface-line/70 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-4 px-4 sm:px-6">
          <Link to="/" className="shrink-0 rounded-lg focus-visible:ring-2 focus-visible:ring-brand-teal" aria-label={t('common.home')}>
            <Logo compact />
          </Link>
          <nav className="ml-4 hidden items-center gap-2 lg:flex" aria-label={t('nav.main')}>
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  cn(
                    'inline-flex h-10 items-center rounded-lg px-3 py-2 text-sm font-semibold transition focus-visible:ring-2 focus-visible:ring-brand-teal',
                    isActive ? 'bg-brand-mint text-brand-deep' : 'text-ink-soft hover:bg-surface-bg hover:text-brand-deep',
                  )
                }
              >
                {t(l.label)}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <div className="flex h-10 items-center">
              <LanguageSelector />
            </div>
            {user && role ? (
              <>
                <Link
                  to="/notifications"
                  className="relative flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft transition hover:bg-brand-mint hover:text-brand-deep focus-visible:ring-2 focus-visible:ring-brand-teal"
                  aria-label={t('nav.notificationsCount', { count: unread })}
                >
                  <Bell className="h-5 w-5" aria-hidden="true" />
                  {unread > 0 ? (
                    <span className="absolute right-1 top-1 min-w-[18px] rounded-full bg-danger px-1 text-center text-[10px] font-bold leading-[18px] text-white">
                      {unread > 9 ? '9+' : unread}
                    </span>
                  ) : null}
                </Link>
                <Link
                  to="/profile"
                  className="hidden h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-ink-soft transition hover:bg-brand-mint hover:text-brand-deep focus-visible:ring-2 focus-visible:ring-brand-teal lg:flex"
                >
                  <UserRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="max-w-[140px] truncate">{profile?.full_name}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="hidden h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-ink-soft transition hover:bg-surface-bg hover:text-brand-deep focus-visible:ring-2 focus-visible:ring-brand-teal lg:flex"
                >
                  <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {t('auth.signOut')}
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="hidden h-10 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-white transition hover:bg-brand-deep focus-visible:ring-2 focus-visible:ring-brand-teal sm:flex"
              >
                {t('nav.signIn')}
              </Link>
            )}
          </div>
        </div>
      </header>

      <main id="main" className="flex-1 pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0">
        <Outlet />
      </main>

      <nav
        style={{ zIndex: Z_INDEX.NAVBAR }}
        className="fixed inset-x-0 bottom-0 border-t border-surface-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        aria-label={t('nav.mobile')}
      >
        <ul className={cn('mx-auto grid max-w-lg', bottom.length === 4 ? 'grid-cols-4' : 'grid-cols-3')}>
          {bottom.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[58px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition',
                    isActive ? 'text-brand' : 'text-ink-muted hover:text-brand-deep',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={cn('flex h-7 w-12 items-center justify-center rounded-full transition', isActive && 'bg-brand-mint')}>
                      <item.icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="max-w-full truncate px-1">{t(item.label)}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <VoiceAssistant />
    </div>
  );
}
