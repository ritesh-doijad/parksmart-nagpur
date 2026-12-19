import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Flame,
  Handshake,
  LayoutDashboard,
  ListChecks,
  MapPinned,
  Menu,
  MessageSquareWarning,
  QrCode,
  ScrollText,
  Users,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { fetchDashboardStats } from '../../services/adminService';
import { Z_INDEX } from '../../constants/zIndex';
import { cn } from '../../utils/format';

const SIDEBAR_GROUPS = [
  {
    title: 'MAIN',
    items: [
      { to: '/admin', label: 'nav.adminOverview', icon: LayoutDashboard, end: true },
      { to: '/admin/intelligence', label: 'nav.intelligence', icon: BarChart3 },
      { to: '/admin/heatmap', label: 'nav.heatmap', icon: Flame },
    ],
  },
  {
    title: 'MODERATION',
    items: [
      { to: '/admin/verification', label: 'nav.queue', icon: ListChecks, badgeKey: 'pending_submissions' },
      { to: '/admin/complaints', label: 'nav.complaints', icon: MessageSquareWarning, badgeKey: 'open_complaints' },
      { to: '/admin/audit', label: 'nav.audit', icon: ScrollText },
    ],
  },
  {
    title: 'MANAGE',
    items: [
      { to: '/admin/lanes', label: 'nav.lanes', icon: MapPinned },
      { to: '/admin/users', label: 'nav.users', icon: Users },
      { to: '/admin/partners', label: 'nav.partners', icon: Handshake },
      { to: '/admin/qr', label: 'nav.qr', icon: QrCode },
    ],
  },
];

export function SidebarItem({ item, collapsed, badge, onClick }) {
  const { t } = useTranslation();
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onClick}
      title={collapsed ? t(item.label) : undefined}
      className={({ isActive }) =>
        cn(
          'flex h-10 items-center gap-2.5 rounded-xl px-2.5 text-[14px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal',
          collapsed && 'justify-center px-0',
          isActive ? 'bg-[#0F5C4D] text-white shadow-sm' : 'text-[#0F1F1A] hover:bg-[#E6F4F0] hover:text-[#0F5C4D]',
        )
      }
    >
      {({ isActive }) => (
        <>
          <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
          {!collapsed ? <span className="min-w-0 flex-1 truncate">{t(item.label)}</span> : null}
          {!collapsed && badge > 0 ? (
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums',
                isActive ? 'bg-white/20 text-white' : 'bg-[#E6F4F0] text-[#0F5C4D]',
              )}
            >
              {badge}
            </span>
          ) : null}
        </>
      )}
    </NavLink>
  );
}

/**
 * Admin shell: sticky collapsible left sidebar (220px -> 64px icon-only) +
 * scrollable main content (max-w-1600, p-6). Below 1024px uses a drawer.
 */
export default function AdminLayout() {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1024 && window.innerWidth < 1280 : false));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [counts, setCounts] = useState({});

  useEffect(() => {
    let active = true;
    fetchDashboardStats()
      .then((s) => {
        if (active && s) setCounts({ pending_submissions: s.pending_submissions || 0, open_complaints: s.open_complaints || 0 });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const renderGroups = (isCollapsed, closeDrawer) => (
    <div className="space-y-3">
      {SIDEBAR_GROUPS.map((group) => (
        <div key={group.title}>
          {!isCollapsed ? (
            <p className="mb-1 px-2.5 text-[10px] font-bold uppercase tracking-wider text-[#5F6F69]">{group.title}</p>
          ) : (
            <div className="mx-auto my-1.5 h-px w-6 bg-[#E5E9E7]" aria-hidden="true" />
          )}
          <div className="space-y-0.5">
            {group.items.map((item) => (
              <SidebarItem
                key={item.to}
                item={item}
                collapsed={isCollapsed}
                badge={item.badgeKey ? counts[item.badgeKey] || 0 : 0}
                onClick={closeDrawer}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] bg-[#F6F8F7]">
      {/* Desktop / Laptop fixed sticky sidebar */}
      <aside
        style={{ zIndex: Z_INDEX.SIDEBAR }}
        className={cn(
          'sticky top-14 hidden h-[calc(100dvh-3.5rem)] shrink-0 flex-col justify-between border-r border-[#E5E9E7] bg-white px-2.5 py-3 transition-[width] duration-200 lg:flex',
          collapsed ? 'w-16' : 'w-[220px]',
        )}
      >
        <nav aria-label={t('nav.adminSections')}>{renderGroups(collapsed)}</nav>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="mt-2 flex h-9 items-center justify-center rounded-xl border border-[#E5E9E7] text-[#5F6F69] transition hover:bg-[#E6F4F0] hover:text-[#0F5C4D] focus-visible:ring-2 focus-visible:ring-brand-teal"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" aria-hidden="true" /> : <ChevronLeft className="h-4 w-4" aria-hidden="true" />}
        </button>
      </aside>

      {/* Mobile / Tablet drawer */}
      {drawerOpen ? (
        <div style={{ zIndex: Z_INDEX.MODAL }} className="fixed inset-0 flex lg:hidden">
          <div className="fixed inset-0 bg-black/30" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <aside className="relative z-10 flex w-64 flex-col border-r border-[#E5E9E7] bg-white p-3 shadow-lift">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5F6F69]">{t('nav.adminSections')}</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={t('common.close')}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#5F6F69] hover:bg-[#E6F4F0]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <nav aria-label={t('nav.adminSections')}>{renderGroups(false, () => setDrawerOpen(false))}</nav>
          </aside>
        </div>
      ) : null}

      {/* Scrollable main content */}
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1600px] p-4 pb-[calc(72px+env(safe-area-inset-bottom))] sm:p-6 lg:pb-6">
          <div className="mb-3 flex items-center lg:hidden">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={t('nav.adminSections')}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E5E9E7] bg-white px-3 text-sm font-semibold text-[#0F1F1A] shadow-sm"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
              <span>{t('nav.adminSections')}</span>
            </button>
          </div>
          <Outlet />
        </div>
      </div>
    </div>
  );
}
