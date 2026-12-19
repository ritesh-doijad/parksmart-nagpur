import {
  Map,
  ScanLine,
  History,
  UserRound,
  LogIn,
  PlusCircle,
  ClipboardList,
  Store,
  LayoutDashboard,
  ListChecks,
  MapPinned,
  MessageSquareWarning,
  Users,
  Handshake,
  QrCode,
  Flame,
  ScrollText,
  Send,
  BarChart3,
  Home,
} from 'lucide-react';

/** Deliberate mobile bottom navigation per role (max 4 items). */
export function bottomNavFor(role) {
  switch (role) {
    case 'driver':
      return [
        { to: '/map', label: 'nav.map', icon: Map, end: true },
        { to: '/scan', label: 'nav.scan', icon: ScanLine },
        { to: '/history', label: 'nav.history', icon: History },
        { to: '/profile', label: 'nav.profile', icon: UserRound },
      ];
    case 'contributor':
      return [
        { to: '/map', label: 'nav.map', icon: Map, end: true },
        { to: '/contributor/new', label: 'nav.suggest', icon: PlusCircle },
        { to: '/contributor', label: 'nav.submissions', icon: ClipboardList, end: true },
        { to: '/profile', label: 'nav.profile', icon: UserRound },
      ];
    case 'partner':
      return [
        { to: '/map', label: 'nav.map', icon: Map, end: true },
        { to: '/partner', label: 'nav.myLanes', icon: Store, end: true },
        { to: '/scan', label: 'nav.scan', icon: ScanLine },
        { to: '/profile', label: 'nav.profile', icon: UserRound },
      ];
    case 'admin':
      return [
        { to: '/admin', label: 'nav.admin', icon: LayoutDashboard, end: true },
        { to: '/admin/verification', label: 'nav.queue', icon: ListChecks },
        { to: '/map', label: 'nav.map', icon: Map, end: true },
        { to: '/profile', label: 'nav.profile', icon: UserRound },
      ];
    default:
      return [
        { to: '/map', label: 'nav.map', icon: Map, end: true },
        { to: '/scan', label: 'nav.scan', icon: ScanLine },
        { to: '/login', label: 'nav.signIn', icon: LogIn },
      ];
  }
}

/** Desktop header links per role. */
export function headerNavFor(role) {
  const base = [{ to: '/map', label: 'nav.map', end: true }];
  switch (role) {
    case 'driver':
      return [...base, { to: '/dashboard', label: 'nav.dashboard' }, { to: '/request-parking', label: 'nav.requestParking' }, { to: '/requests', label: 'nav.myRequests' }, { to: '/scan', label: 'nav.scan' }, { to: '/history', label: 'nav.history' }];
    case 'contributor':
      return [...base, { to: '/contributor', label: 'nav.submissions', end: true }, { to: '/contributor/new', label: 'nav.suggest' }, { to: '/history', label: 'nav.history' }];
    case 'partner':
      return [...base, { to: '/partner', label: 'nav.myLanes', end: true }, { to: '/contributor', label: 'nav.submissions', end: true }, { to: '/scan', label: 'nav.scan' }];
    case 'admin':
      return [...base, { to: '/admin', label: 'nav.admin' }];
    default:
      return [{ to: '/', label: 'common.home', icon: Home, end: true }, ...base, { to: '/scan', label: 'nav.scan' }, { to: '/privacy', label: 'nav.privacy' }];
  }
}

export const ADMIN_NAV = [
  { to: '/admin', label: 'nav.adminOverview', icon: LayoutDashboard, end: true },
  { to: '/admin/intelligence', label: 'nav.intelligence', icon: BarChart3 },
  { to: '/admin/verification', label: 'nav.queue', icon: ListChecks },
  { to: '/admin/lanes', label: 'nav.lanes', icon: MapPinned },
  { to: '/admin/complaints', label: 'nav.complaints', icon: MessageSquareWarning },
  { to: '/admin/users', label: 'nav.users', icon: Users },
  { to: '/admin/partners', label: 'nav.partners', icon: Handshake },
  { to: '/admin/qr', label: 'nav.qr', icon: QrCode },
  { to: '/admin/heatmap', label: 'nav.heatmap', icon: Flame },
  { to: '/admin/audit', label: 'nav.audit', icon: ScrollText },
];
