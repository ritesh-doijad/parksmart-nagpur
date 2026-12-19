import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, Download, Eye, LogOut, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useOffline } from '../../context/OfflineContext';
import LanguageSelector from '../common/LanguageSelector';
import NotificationBell from '../common/NotificationBell';
import { ConfigBanner, OfflineBanner, SyncQueueModal, UpdateBanner } from '../common/Banners';
import VoiceAssistant from '../voice/VoiceAssistant';
import { bottomNavFor, headerNavFor } from './navigation';
import { cn } from '../../utils/format';
import { Z_INDEX } from '../../constants/zIndex';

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
  const { online, pendingCount, conflictCount, syncing, canInstall, promptInstall } = useOffline();
  const location = useLocation();
  const navigate = useNavigate();
  const guestNext = encodeURIComponent(location.pathname + location.search);
  const bottom = bottomNavFor(role);
  const links = headerNavFor(role);
  const [menuOpen, setMenuOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDocClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const firstName = (profile?.full_name || 'User').trim().split(/\s+/)[0];
  const initial = firstName.charAt(0).toUpperCase() || 'U';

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
      <UpdateBanner />
      <ConfigBanner />
      <OfflineBanner />
      <header style={{ zIndex: Z_INDEX.NAVBAR }} className="sticky top-0 border-b border-[#E5E9E7] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-4 px-4 sm:px-6">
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
                    isActive ? 'bg-[#E6F4F0] text-[#0F5C4D]' : 'text-ink-soft hover:bg-[#E6F4F0]/60 hover:text-[#0F5C4D]',
                  )
                }
              >
                {t(l.label)}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => (pendingCount + conflictCount > 0 ? setQueueOpen(true) : undefined)}
              aria-label={online ? t('offline.statusOnline') : t('offline.statusOffline')}
              className={cn(
                'hidden h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold sm:inline-flex',
                !online
                  ? 'border-warn/30 bg-warn-soft text-warn'
                  : conflictCount > 0
                    ? 'border-danger/30 bg-danger-soft text-danger'
                    : pendingCount > 0 || syncing
                      ? 'border-brand/25 bg-brand-mint text-brand-deep'
                      : 'border-[#E5E9E7] bg-[#F6F8F7] text-[#5F6F69]',
              )}
            >
              {syncing ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-brand" aria-hidden="true" />
              ) : online ? (
                <Wifi className="h-3.5 w-3.5 text-ok" aria-hidden="true" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-warn" aria-hidden="true" />
              )}
              <span>
                {!online
                  ? t('offline.badgeOffline')
                  : syncing
                    ? t('offline.badgeSyncing')
                    : pendingCount + conflictCount > 0
                      ? t('offline.badgePending', { count: pendingCount + conflictCount })
                      : t('offline.badgeOnline')}
              </span>
            </button>
            {canInstall ? (
              <button
                type="button"
                onClick={promptInstall}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#0F5C4D]/25 bg-[#E6F4F0] px-2.5 text-xs font-semibold text-[#0F5C4D] hover:bg-[#d3ede6]"
              >
                <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden xs:inline">{t('pwa.install')}</span>
              </button>
            ) : null}
            <div className="flex h-10 items-center">
              <LanguageSelector />
            </div>
            {user && role ? (
              <>
                <NotificationBell />
                <div ref={menuRef} className="relative hidden lg:block">
                  <button
                    type="button"
                    onClick={() => setMenuOpen((o) => !o)}
                    aria-expanded={menuOpen}
                    aria-haspopup="menu"
                    className="flex h-10 items-center gap-2 rounded-xl px-2.5 text-sm font-semibold text-[#0F1F1A] transition hover:bg-[#E6F4F0] focus-visible:ring-2 focus-visible:ring-brand-teal"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0F5C4D] text-xs font-bold text-white">
                      {initial}
                    </span>
                    <span className="whitespace-nowrap">{firstName}</span>
                    <ChevronDown className="h-4 w-4 text-[#5F6F69]" aria-hidden="true" />
                  </button>
                  {menuOpen ? (
                    <div role="menu" className="absolute right-0 mt-1.5 w-56 rounded-xl border border-[#E5E9E7] bg-white p-2 shadow-lift">
                      <div className="border-b border-[#E5E9E7] px-2.5 py-2">
                        <p className="text-sm font-semibold text-[#0F1F1A]">{profile?.full_name}</p>
                        <p className="text-xs uppercase tracking-wide text-[#5F6F69]">{t(`roles.${role}`)}</p>
                      </div>
                      <Link
                        to="/profile"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="mt-1 flex h-9 items-center rounded-lg px-2.5 text-sm font-medium text-[#0F1F1A] hover:bg-[#E6F4F0]"
                      >
                        {t('nav.profile')}
                      </Link>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          handleSignOut();
                        }}
                        className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-danger hover:bg-danger-soft/60"
                      >
                        <LogOut className="h-4 w-4" aria-hidden="true" />
                        {t('auth.signOut')}
                      </button>
                    </div>
                  ) : null}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <span className="hidden items-center gap-1 rounded-full border border-[#0F5C4D]/25 bg-[#E6F4F0] px-2.5 py-1 text-xs font-semibold text-[#0F5C4D] md:inline-flex">
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Guest Mode
                </span>
                <Link
                  to={`/login?next=${guestNext}`}
                  className="hidden h-10 items-center rounded-xl border border-[#E5E9E7] bg-white px-3.5 text-sm font-semibold text-[#0F1F1A] transition hover:border-[#0F5C4D] focus-visible:ring-2 focus-visible:ring-brand-teal sm:flex"
                >
                  {t('nav.signIn')}
                </Link>
                <Link
                  to={`/register?next=${guestNext}`}
                  className="hidden h-10 items-center rounded-xl bg-brand px-3.5 text-sm font-semibold text-white transition hover:bg-brand-deep focus-visible:ring-2 focus-visible:ring-brand-teal md:flex"
                >
                  Create Account
                </Link>
              </div>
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
      <SyncQueueModal open={queueOpen} onClose={() => setQueueOpen(false)} />
    </div>
  );
}
