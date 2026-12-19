import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import {
  ArrowRight,
  Award,
  BarChart3,
  Building2,
  Car,
  CheckCircle2,
  Clock,
  Compass,
  Flame,
  Flag,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Phone,
  PlusCircle,
  QrCode,
  ScrollText,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { homePathForRole } from '../../utils/permissions';
import { cn } from '../../utils/format';

const STATUSES = [
  { label: 'Available', color: '#16A34A' },
  { label: 'Limited', color: '#D97706' },
  { label: 'Full', color: '#DC2626' },
];

const INITIAL_LANES = [
  { name: 'Sitabuldi Lane', statusIdx: 0 },
  { name: 'Dharampeth Lane', statusIdx: 1 },
  { name: 'Sadar Lane', statusIdx: 2 },
];

const ROLE_TABS = [
  {
    id: 'd',
    label: 'Customers / Drivers',
    items: [
      { icon: MapPin, title: 'Live availability', body: 'See Available, Limited or Full on every lane, with the time of the last update.' },
      { icon: Compass, title: '2W and 4W filters', body: 'Show only lanes that fit your vehicle, sorted by distance.' },
      { icon: QrCode, title: 'QR check-in & check-out', body: 'Scan the lane QR sticker to view verified details and track your parking session.' },
      { icon: Flag, title: 'Report and complain', body: 'Report live availability or raise a complaint and track its status.' },
    ],
  },
  {
    id: 'c',
    label: 'Parking Owners / Contributors',
    items: [
      { icon: PlusCircle, title: 'Submit parking locations', body: 'Pin a location, add capacity and photos, then submit for admin verification.' },
      { icon: QrCode, title: 'Generate QR stickers', body: 'Create, preview, download and print official QR stickers for your verified lanes.' },
      { icon: CheckCircle2, title: 'Track every submission', body: 'Pending, verified or rejected, with the admin’s reason.' },
      { icon: Award, title: 'Earn impact points', body: 'Send live reports and build your contributor level.' },
    ],
  },
  {
    id: 'a',
    label: 'Super Admins',
    items: [
      { icon: ShieldCheck, title: 'Verify & approve lanes', body: 'Review owner registrations and approve only legally permitted locations.' },
      { icon: BarChart3, title: 'Demand insights', body: 'Monitor searches, check-ins, reports and parking intelligence across Nagpur.' },
      { icon: Flame, title: 'Demand heatmap', body: 'Spot the busiest areas and plan new lanes there.' },
      { icon: ScrollText, title: 'Users, QR & audit logs', body: 'Manage users, generate QR stickers for eligible lanes, and audit every change.' },
    ],
  },
];

const ROLE_PORTALS = [
  {
    role: 'Customer / Driver',
    icon: Car,
    badge: 'Public & Driver Access',
    description: 'Discover admin-verified parking lanes, navigate directly, scan QR stickers to check in/out, and report live availability.',
    primary: { label: 'Find Parking', to: '/map' },
    secondary: { label: 'Driver Login / Register', to: '/login' },
  },
  {
    role: 'Parking Owner / Contributor',
    icon: Building2,
    badge: 'Owner & Community Portal',
    description: 'Submit new parking locations, await admin verification, manage authorized lanes, and download or print QR stickers.',
    primary: { label: 'Register as Parking Owner', to: '/register?role=contributor' },
    secondary: { label: 'Contributor Login', to: '/login?next=/contributor' },
  },
  {
    role: 'Super Admin',
    icon: ShieldCheck,
    badge: 'Authorized Municipal Access',
    description: 'Verify submitted parking locations, review registrations, monitor parking activity, manage users, and oversee QR stickers.',
    primary: { label: 'Super Admin Login', to: '/login?next=/admin' },
    note: 'Admin accounts are provisioned internally. Public admin registration is disabled.',
  },
];

const STATS = [
  { target: 10, label: 'verified lanes' },
  { target: 305, label: 'two-wheeler bays' },
  { target: 80, label: 'four-wheeler bays' },
  { target: 3, label: 'languages' },
];

const NAV_LINKS = [
  { label: 'Home', href: '#top' },
  { label: 'About Us', href: '#about' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'Find Parking', to: '/map' },
  { label: 'Contact Us', href: '#contact' },
];

const EASE_OUT = [0.22, 1, 0.36, 1];

gsap.registerPlugin(ScrollTrigger);

export default function LandingPage() {
  const { isAuthenticated, role, signOut } = useAuth();
  const navigate = useNavigate();
  const [lanes, setLanes] = useState(INITIAL_LANES);
  const [flashIdx, setFlashIdx] = useState(null);
  const [activeRole, setActiveRole] = useState('d');
  const [counts, setCounts] = useState(STATS.map(() => 0));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const rootRef = useRef(null);
  const canvasRef = useRef(null);
  const heroRef = useRef(null);
  const statsRef = useRef(null);

  const { scrollYProgress } = useScroll();
  const progressScale = useSpring(scrollYProgress, { stiffness: 160, damping: 24, restDelta: 0.001 });

  // Interactive 3D tilt for the live map preview card
  const tiltX = useMotionValue(0);
  const tiltY = useMotionValue(0);
  const rotateX = useSpring(useTransform(tiltY, [-0.5, 0.5], [6, -6]), { stiffness: 220, damping: 22 });
  const rotateY = useSpring(useTransform(tiltX, [-0.5, 0.5], [-6, 6]), { stiffness: 220, damping: 22 });

  const handleCardMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    tiltX.set((e.clientX - rect.left) / rect.width - 0.5);
    tiltY.set((e.clientY - rect.top) / rect.height - 0.5);
  };
  const handleCardLeave = () => {
    tiltX.set(0);
    tiltY.set(0);
  };

  const dashboardPath = role ? homePathForRole(role) : '/dashboard';

  const handleSignOut = async () => {
    await signOut().catch(() => {});
    setMobileMenuOpen(false);
    navigate('/', { replace: true });
  };

  // GSAP Hero timeline + ScrollTrigger section choreography
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return undefined;

    const ctx = gsap.context(() => {
      gsap.from('.gsap-hero-item', {
        y: 28,
        opacity: 0,
        duration: 0.75,
        stagger: 0.1,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });

      gsap.from('.gsap-hero-card', {
        y: 34,
        scale: 0.95,
        opacity: 0,
        duration: 0.85,
        delay: 0.2,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });

      gsap.utils.toArray('.gsap-stagger-group').forEach((group) => {
        const cards = group.querySelectorAll('.gsap-stagger-card');
        if (!cards.length) return;
        gsap.from(cards, {
          y: 30,
          opacity: 0,
          duration: 0.65,
          stagger: 0.12,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: group,
            start: 'top 84%',
            once: true,
          },
        });
      });

      gsap.utils.toArray('.gsap-reveal').forEach((el) => {
        gsap.from(el, {
          y: 24,
          opacity: 0,
          duration: 0.65,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: el,
            start: 'top 86%',
            once: true,
          },
        });
      });
    }, root);

    return () => ctx.revert();
  }, []);

  // Animate live lane statuses on the preview map
  useEffect(() => {
    const id = setInterval(() => {
      const idx = Math.floor(Math.random() * 3);
      setLanes((prev) => prev.map((l, i) => (i === idx ? { ...l, statusIdx: (l.statusIdx + 1) % 3 } : l)));
      setFlashIdx(idx);
      setTimeout(() => setFlashIdx(null), 650);
    }, 2600);
    return () => clearInterval(id);
  }, []);

  // Animate stat counters when visible
  useEffect(() => {
    const el = statsRef.current;
    if (!el) return undefined;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced) {
      setCounts(STATS.map((s) => s.target));
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const tick = (now) => {
          const p = Math.min((now - start) / 1200, 1);
          const ease = 1 - Math.pow(1 - p, 3);
          setCounts(STATS.map((s) => Math.round(s.target * ease)));
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Subtle interactive particle network in hero background
  useEffect(() => {
    const cv = canvasRef.current;
    const hero = heroRef.current;
    if (!cv || !hero) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return undefined;
    const cx = cv.getContext('2d');
    if (!cx) return undefined;

    let rafId = 0;
    let width = (cv.width = hero.offsetWidth);
    let height = (cv.height = hero.offsetHeight);
    const mouse = { x: -999, y: -999 };
    const count = window.innerWidth < 700 ? 24 : 52;
    const particles = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.5,
      vy: (Math.random() - 0.5) * 0.5,
    }));

    const onResize = () => {
      width = cv.width = hero.offsetWidth;
      height = cv.height = hero.offsetHeight;
    };
    const onMove = (e) => {
      const r = hero.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
    };
    const onLeave = () => {
      mouse.x = -999;
      mouse.y = -999;
    };

    window.addEventListener('resize', onResize);
    hero.addEventListener('mousemove', onMove);
    hero.addEventListener('mouseleave', onLeave);

    const draw = () => {
      rafId = requestAnimationFrame(draw);
      cx.clearRect(0, 0, width, height);
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const d = Math.hypot(dx, dy);
        if (d > 0 && d < 130) {
          p.x += (dx / d) * 1.1;
          p.y += (dy / d) * 1.1;
        }
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > width) p.vx *= -1;
        if (p.y < 0 || p.y > height) p.vy *= -1;
        cx.fillStyle = 'rgba(15, 92, 77, 0.45)';
        cx.beginPath();
        cx.arc(p.x, p.y, 2, 0, Math.PI * 2);
        cx.fill();
        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dist = Math.hypot(p.x - q.x, p.y - q.y);
          if (dist < 110) {
            cx.strokeStyle = `rgba(15, 92, 77, ${0.2 * (1 - dist / 110)})`;
            cx.beginPath();
            cx.moveTo(p.x, p.y);
            cx.lineTo(q.x, q.y);
            cx.stroke();
          }
        }
      }
    };
    draw();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      hero.removeEventListener('mousemove', onMove);
      hero.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  const currentTab = ROLE_TABS.find((r) => r.id === activeRole) || ROLE_TABS[0];

  return (
    <MotionConfig reducedMotion="user">
      <div ref={rootRef} id="top" className="min-h-dvh scroll-smooth bg-[#F6F8F7] text-[#0F1F1A]">
        {/* Top scroll progress indicator */}
        <motion.div
          style={{ scaleX: progressScale }}
          className="fixed left-0 right-0 top-0 z-50 h-[3px] origin-left bg-gradient-to-r from-[#0F5C4D] via-[#16A34A] to-[#D97706]"
          aria-hidden="true"
        />

        {/* Public Landing Navbar */}
        <nav className="sticky top-0 z-40 border-b border-[#E5E9E7] bg-white/95 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-[1160px] items-center justify-between gap-4 px-5">
            <a href="#top" className="flex items-center gap-2.5 rounded-lg focus-visible:ring-2 focus-visible:ring-[#0F5C4D]">
              <img src="/favicon.svg" alt="" className="h-8 w-8" width="32" height="32" />
              <span className="leading-tight">
                <span className="block text-[15px] font-extrabold text-[#0F1F1A]">ParkSmart</span>
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#0F5C4D]">Nagpur</span>
              </span>
            </a>

            <div className="hidden items-center gap-6 text-sm font-semibold text-[#5F6F69] md:flex">
              {NAV_LINKS.map((item) =>
                item.to ? (
                  <Link key={item.label} to={item.to} className="transition hover:text-[#0F5C4D]">
                    {item.label}
                  </Link>
                ) : (
                  <a key={item.label} href={item.href} className="transition hover:text-[#0F5C4D]">
                    {item.label}
                  </a>
                ),
              )}
            </div>

            <div className="hidden items-center gap-2.5 md:flex">
              {isAuthenticated && role ? (
                <>
                  <Link
                    to={dashboardPath}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F5C4D] px-4 text-sm font-bold text-white transition hover:bg-[#123C35]"
                  >
                    <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                    Dashboard
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E5E9E7] bg-white px-3.5 text-sm font-semibold text-[#0F1F1A] transition hover:border-[#0F5C4D]"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/map"
                    className="inline-flex min-h-[40px] items-center rounded-xl border border-[#0F5C4D]/30 bg-[#E6F4F0] px-3.5 text-sm font-bold text-[#0F5C4D] transition hover:bg-[#0F5C4D] hover:text-white"
                  >
                    Continue as Guest
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex min-h-[40px] items-center rounded-xl border border-[#E5E9E7] bg-white px-4 text-sm font-bold text-[#0F1F1A] transition hover:border-[#0F5C4D]"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    className="inline-flex min-h-[40px] items-center rounded-xl bg-[#0F5C4D] px-4 text-sm font-bold text-white transition hover:bg-[#123C35]"
                  >
                    Register
                  </Link>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E9E7] bg-white text-[#0F1F1A] md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>

          <AnimatePresence>
            {mobileMenuOpen ? (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: EASE_OUT }}
                className="overflow-hidden border-t border-[#E5E9E7] bg-white px-5 py-4 md:hidden"
              >
                <div className="flex flex-col gap-2">
                  {NAV_LINKS.map((item) =>
                    item.to ? (
                      <Link
                        key={item.label}
                        to={item.to}
                        onClick={() => setMobileMenuOpen(false)}
                        className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[#0F1F1A] hover:bg-[#E6F4F0]"
                      >
                        {item.label}
                      </Link>
                    ) : (
                      <a
                        key={item.label}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[#0F1F1A] hover:bg-[#E6F4F0]"
                      >
                        {item.label}
                      </a>
                    ),
                  )}
                  <div className="mt-2 grid grid-cols-2 gap-2 border-t border-[#E5E9E7] pt-3">
                    {isAuthenticated && role ? (
                      <>
                        <Link
                          to={dashboardPath}
                          onClick={() => setMobileMenuOpen(false)}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0F5C4D] px-3 text-sm font-bold text-white"
                        >
                          Dashboard
                        </Link>
                        <button
                          type="button"
                          onClick={handleSignOut}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E5E9E7] px-3 text-sm font-semibold"
                        >
                          Sign out
                        </button>
                      </>
                    ) : (
                      <>
                        <Link
                          to="/login"
                          onClick={() => setMobileMenuOpen(false)}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E5E9E7] px-3 text-sm font-bold"
                        >
                          Login
                        </Link>
                        <Link
                          to="/register"
                          onClick={() => setMobileMenuOpen(false)}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0F5C4D] px-3 text-sm font-bold text-white"
                        >
                          Register
                        </Link>
                      </>
                    )}
                  </div>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </nav>

        {/* Hero */}
        <header ref={heroRef} className="relative overflow-hidden py-12 sm:py-16">
          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" />
          {/* Ambient smart-city glow */}
          <motion.div
            aria-hidden="true"
            animate={{ scale: [1, 1.12, 1], opacity: [0.35, 0.55, 0.35] }}
            transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[#16A34A]/15 blur-3xl"
          />
          <motion.div
            aria-hidden="true"
            animate={{ scale: [1, 1.15, 1], opacity: [0.25, 0.45, 0.25] }}
            transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut', delay: 1.5 }}
            className="pointer-events-none absolute -right-24 top-10 h-80 w-80 rounded-full bg-[#0F5C4D]/15 blur-3xl"
          />

          <div className="relative z-10 mx-auto grid max-w-[1160px] items-center gap-10 px-5 lg:grid-cols-[1.05fr_1fr]">
            <div>
              <span className="gsap-hero-item mb-4 inline-flex items-center gap-2 rounded-full bg-[#E6F4F0] px-3.5 py-1.5 text-xs font-bold text-[#0F5C4D]">
                <span className="h-2 w-2 animate-ping rounded-full bg-[#16A34A]" aria-hidden="true" />
                Live Smart Parking · Nagpur
              </span>
              <h1 className="gsap-hero-item text-4xl font-extrabold leading-[1.08] tracking-tight text-[#0F1F1A] sm:text-6xl">
                Know where to <span className="text-[#0F5C4D]">park</span> before you <span className="text-[#0F5C4D]">arrive.</span>
              </h1>
              <p className="gsap-hero-item mt-5 max-w-[46ch] text-base leading-relaxed text-[#5F6F69] sm:text-lg">
                Discover admin-verified parking in Nagpur’s side lanes, view live 2W and 4W availability, scan QR stickers to check in, and help the city park smarter.
              </p>
              <div className="gsap-hero-item mt-7 flex flex-wrap gap-3">
                <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}>
                  <Link
                    to="/map"
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0F5C4D] px-6 text-[15px] font-bold text-white shadow-sm transition hover:bg-[#123C35]"
                  >
                    Continue as Guest
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </motion.div>
                <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}>
                  <Link
                    to="/login"
                    className="inline-flex min-h-[46px] items-center justify-center rounded-xl border-[1.5px] border-[#0F5C4D] bg-white px-6 text-[15px] font-bold text-[#0F5C4D] transition hover:bg-[#E6F4F0]"
                  >
                    Login
                  </Link>
                </motion.div>
                <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}>
                  <Link
                    to="/register"
                    className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-[#E5E9E7] bg-white px-5 text-[15px] font-semibold text-[#0F1F1A] transition hover:border-[#0F5C4D]"
                  >
                    Register
                  </Link>
                </motion.div>
                <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}>
                  <Link
                    to="/register?role=contributor"
                    className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-[#E5E9E7] bg-white px-5 text-[15px] font-semibold text-[#5F6F69] transition hover:border-[#0F5C4D] hover:text-[#0F5C4D]"
                  >
                    Register as Parking Owner
                  </Link>
                </motion.div>
              </div>
            </div>

            {/* Interactive 3D Tilt Map Preview Card */}
            <motion.div
              style={{ rotateX, rotateY, transformPerspective: 900 }}
              onMouseMove={handleCardMove}
              onMouseLeave={handleCardLeave}
              className="gsap-hero-card rounded-[20px] border border-[#E5E9E7] bg-white p-3.5 shadow-lift will-change-transform"
              aria-label="Animated preview of live parking lanes on a map"
            >
              <svg className="block h-auto w-full rounded-[14px] bg-[#E6F4F0]" viewBox="0 0 400 260" role="img" aria-label="City map with moving vehicles and parking lanes">
                <path fill="none" stroke="#FFFFFF" strokeWidth="14" strokeLinecap="round" d="M0 70 H400" />
                <path fill="none" stroke="#FFFFFF" strokeWidth="14" strokeLinecap="round" d="M0 190 H400" />
                <path fill="none" stroke="#FFFFFF" strokeWidth="14" strokeLinecap="round" d="M110 0 V260" />
                <path fill="none" stroke="#FFFFFF" strokeWidth="14" strokeLinecap="round" d="M290 0 V260" />
                <path fill="none" stroke="#FFFFFF" strokeWidth="8" d="M0 130 C120 130 160 60 400 100" />
                {[
                  { cx: 60, cy: 48, idx: lanes[0].statusIdx },
                  { cx: 200, cy: 48, idx: lanes[1].statusIdx },
                  { cx: 340, cy: 212, idx: lanes[2].statusIdx },
                ].map((pin, i) => (
                  <g key={i}>
                    <circle cx={pin.cx} cy={pin.cy} r="10" fill={STATUSES[pin.idx].color} className="transition-colors duration-500" />
                    <text x={pin.cx} y={pin.cy + 4} textAnchor="middle" fontSize="11" fontWeight="800" fill="#fff">
                      P
                    </text>
                  </g>
                ))}
                <circle r="6" fill="#0F5C4D">
                  <animateMotion dur="7s" repeatCount="indefinite" path="M-10 70 H410" />
                </circle>
                <circle r="6" fill="#D97706">
                  <animateMotion dur="9s" repeatCount="indefinite" path="M410 190 H-10" />
                </circle>
                <circle r="6" fill="#2563EB">
                  <animateMotion dur="6s" repeatCount="indefinite" path="M110 -10 V270" />
                </circle>
              </svg>
              <div className="mt-3 grid gap-2">
                {lanes.map((lane, i) => {
                  const st = STATUSES[lane.statusIdx];
                  return (
                    <motion.div
                      key={lane.name}
                      layout
                      className={cn(
                        'flex items-center justify-between rounded-xl border border-[#E5E9E7] px-3.5 py-2.5 text-sm font-medium transition-colors',
                        flashIdx === i && 'bg-[#E6F4F0]',
                      )}
                    >
                      <span>{lane.name}</span>
                      <span className="min-w-[82px] rounded-full px-2.5 py-0.5 text-center text-xs font-bold text-white transition-colors" style={{ background: st.color }}>
                        {st.label}
                      </span>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>
          </div>
        </header>

        {/* Stats */}
        <div ref={statsRef} className="bg-[#0F1F1A] py-12 text-[#F6F8F7]">
          <div className="gsap-stagger-group mx-auto grid max-w-[1160px] grid-cols-2 gap-6 px-5 text-center md:grid-cols-4">
            {STATS.map((s, i) => (
              <div key={s.label} className="gsap-stagger-card">
                <b className="block text-4xl font-extrabold leading-none sm:text-5xl">{counts[i]}</b>
                <span className="mt-1.5 block text-sm text-[#97AAA3]">{s.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* About Us */}
        <section id="about" className="scroll-mt-20 border-b border-[#E5E9E7] bg-white py-16">
          <div className="mx-auto max-w-[1160px] px-5">
            <div className="gsap-reveal">
              <span className="inline-block rounded-full bg-[#E6F4F0] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#0F5C4D]">
                About Us
              </span>
              <h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">Discover. Verify. Park.</h2>
              <p className="mt-3 max-w-[68ch] text-base leading-relaxed text-[#5F6F69]">
                ParkSmart Nagpur helps drivers find underutilised, legally permitted parking in Nagpur’s busy commercial hubs like Sitabuldi, Dharampeth and Sadar. Only admin-verified locations are shown as verified legal parking, while live community availability reports remain separate and automatically expire after 30 minutes.
              </p>
            </div>
            <div className="gsap-stagger-group mt-8 grid gap-5 sm:grid-cols-3">
              {[
                { icon: ShieldCheck, title: 'Admin-verified legality', body: 'Every parking location stays pending until verified by a Super Admin with official hours and capacity.' },
                { icon: Clock, title: '30-minute live reports', body: 'Availability reports expire automatically after 30 minutes so stale data is never shown as live.' },
                { icon: QrCode, title: 'QR sticker check-in', body: 'Verified lanes carry unique QR stickers for quick detail lookup, check-in and check-out.' },
              ].map((card) => (
                <motion.div
                  key={card.title}
                  whileHover={{ y: -4 }}
                  className="gsap-stagger-card rounded-2xl border border-[#E5E9E7] bg-[#F6F8F7] p-5 transition-shadow hover:shadow-md"
                >
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#E6F4F0] text-[#0F5C4D]">
                    <card.icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-lg font-bold">{card.title}</h3>
                  <p className="mt-1 text-sm text-[#5F6F69]">{card.body}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Separate Role Entry Points */}
        <section id="roles" className="scroll-mt-20 py-16">
          <div className="mx-auto max-w-[1160px] px-5">
            <div className="gsap-reveal">
              <h2 className="text-3xl font-extrabold sm:text-4xl">Choose your entry point.</h2>
              <p className="mt-2 text-[#5F6F69]">Dedicated workflows and role-based dashboards for drivers, parking owners, and city administrators.</p>
            </div>

            <div className="gsap-stagger-group mt-8 grid gap-5 lg:grid-cols-3">
              {ROLE_PORTALS.map((portal) => (
                <motion.div
                  key={portal.role}
                  whileHover={{ y: -5 }}
                  className="gsap-stagger-card flex flex-col rounded-2xl border border-[#E5E9E7] bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-shadow hover:shadow-lg"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E6F4F0] text-[#0F5C4D]">
                      <portal.icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <span className="rounded-full bg-[#F6F8F7] px-3 py-1 text-xs font-semibold text-[#5F6F69]">{portal.badge}</span>
                  </div>
                  <h3 className="mt-4 text-xl font-bold">{portal.role}</h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-[#5F6F69]">{portal.description}</p>
                  {portal.note ? <p className="mt-3 rounded-xl bg-[#F6F8F7] px-3 py-2 text-xs text-[#5F6F69]">{portal.note}</p> : null}
                  <div className="mt-5 flex flex-col gap-2">
                    <Link
                      to={portal.primary.to}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#0F5C4D] px-4 text-sm font-bold text-white transition hover:bg-[#123C35]"
                    >
                      {portal.primary.label}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    {portal.secondary ? (
                      <Link
                        to={portal.secondary.to}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E5E9E7] bg-white px-4 text-sm font-semibold text-[#0F1F1A] transition hover:border-[#0F5C4D]"
                      >
                        {portal.secondary.label}
                      </Link>
                    ) : null}
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Role Features */}
        <section id="features" className="scroll-mt-20 border-t border-[#E5E9E7] bg-white py-16">
          <div className="mx-auto max-w-[1160px] px-5">
            <div className="gsap-reveal">
              <h2 className="text-3xl font-extrabold sm:text-4xl">One platform, three roles.</h2>
              <p className="mt-2 text-[#5F6F69]">Pick a role to inspect its capabilities.</p>
            </div>
            <div className="mt-6 flex flex-wrap gap-2" role="tablist">
              {ROLE_TABS.map((tab) => {
                const selected = activeRole === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveRole(tab.id)}
                    className={cn(
                      'relative min-h-[44px] rounded-full border-[1.5px] px-5 text-sm font-bold transition',
                      selected ? 'border-[#0F5C4D] text-white' : 'border-[#E5E9E7] bg-white text-[#0F1F1A] hover:border-[#0F5C4D]',
                    )}
                  >
                    {selected ? (
                      <motion.span
                        layoutId="role-tab-pill"
                        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                        className="absolute inset-0 rounded-full bg-[#0F5C4D]"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
            <AnimatePresence mode="wait">
              <motion.div
                key={activeRole}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: EASE_OUT }}
                className="mt-5 grid gap-5 sm:grid-cols-2"
              >
                {currentTab.items.map((item) => (
                  <motion.div
                    key={item.title}
                    whileHover={{ y: -3 }}
                    className="rounded-2xl border border-[#E5E9E7] bg-[#F6F8F7] p-5 transition-shadow hover:shadow-sm"
                  >
                    <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#E6F4F0] text-[#0F5C4D]">
                      <item.icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="text-lg font-bold">{item.title}</h3>
                    <p className="mt-1 text-sm text-[#5F6F69]">{item.body}</p>
                  </motion.div>
                ))}
              </motion.div>
            </AnimatePresence>
          </div>
        </section>

        {/* 3 Steps */}
        <section id="how-it-works" className="scroll-mt-20 border-y border-[#E5E9E7] bg-[#F6F8F7] py-16">
          <div className="mx-auto max-w-[1160px] px-5">
            <h2 className="gsap-reveal text-3xl font-extrabold sm:text-4xl">
              How it works.
            </h2>
            <div className="gsap-stagger-group mt-10 grid gap-6 md:grid-cols-3">
              {[
                { n: 1, title: 'Discover & verify', body: 'Open the map, filter 2W or 4W, and check admin-verified legal hours.' },
                { n: 2, title: 'Navigate & scan QR', body: 'Follow directions to the lane and scan the QR sticker to check in.' },
                { n: 3, title: 'Check out & report', body: 'End your session on exit and share live availability with others.' },
              ].map((s) => (
                <motion.div
                  key={s.n}
                  whileHover={{ y: -4 }}
                  className="gsap-stagger-card rounded-2xl border border-[#E5E9E7] bg-white p-6 text-center transition-shadow hover:shadow-md"
                >
                  <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border-[3px] border-[#0F5C4D] bg-white text-xl font-extrabold text-[#0F5C4D]">
                    {s.n}
                  </div>
                  <h3 className="text-lg font-bold">{s.title}</h3>
                  <p className="mx-auto mt-1 max-w-[28ch] text-sm text-[#5F6F69]">{s.body}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Languages */}
        <div className="border-b border-[#E5E9E7] bg-white py-5 text-center text-lg font-extrabold tracking-wide text-[#0F5C4D]">
          English · हिन्दी · मराठी
        </div>

        {/* Contact Us */}
        <section id="contact" className="scroll-mt-20 py-16">
          <div className="mx-auto grid max-w-[1160px] gap-8 px-5 md:grid-cols-2 md:items-center">
            <div className="gsap-reveal">
              <span className="inline-block rounded-full bg-[#E6F4F0] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#0F5C4D]">
                Contact Us
              </span>
              <h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">Partner with Nagpur’s smart parking network.</h2>
              <p className="mt-3 text-sm leading-relaxed text-[#5F6F69]">
                Have a parking lane to list, feedback on a location, or municipal verification questions? Reach out to our Nagpur coordination team.
              </p>
              <div className="mt-5 space-y-2.5 text-sm text-[#0F1F1A]">
                <p className="flex items-center gap-2.5">
                  <Mail className="h-4 w-4 text-[#0F5C4D]" aria-hidden="true" />
                  <span>support@parksmartnagpur.in</span>
                </p>
                <p className="flex items-center gap-2.5">
                  <Phone className="h-4 w-4 text-[#0F5C4D]" aria-hidden="true" />
                  <span>Mon–Sat, 9:00 AM – 7:00 PM IST · Nagpur</span>
                </p>
              </div>
            </div>

            <div className="gsap-reveal rounded-[28px] bg-gradient-to-br from-[#0F5C4D] via-[#0B7A64] to-[#0F5C4D] px-7 py-10 text-center text-white shadow-lift">
              <h3 className="mx-auto max-w-[16ch] text-2xl font-extrabold sm:text-3xl">Next time, park on the first try.</h3>
              <p className="mt-2.5 text-sm text-white/85">Free to use. Works on your phone and laptop.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}>
                  <Link
                    to="/map"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-white px-5 text-sm font-bold text-[#0F5C4D] transition"
                  >
                    Find Parking
                  </Link>
                </motion.div>
                <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}>
                  <Link
                    to="/register"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/40 px-5 text-sm font-bold text-white transition hover:bg-white/10"
                  >
                    Get Started
                  </Link>
                </motion.div>
              </div>
            </div>
          </div>
        </section>

        <footer className="border-t border-[#E5E9E7] bg-white py-8 text-sm text-[#5F6F69]">
          <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-4 px-5">
            <span>© 2026 ParkSmart Nagpur</span>
            <div className="flex flex-wrap gap-5">
              <Link to="/map" className="hover:text-[#0F5C4D]">Find Parking</Link>
              <Link to="/privacy" className="hover:text-[#0F5C4D]">Privacy</Link>
              <Link to="/login" className="hover:text-[#0F5C4D]">Login</Link>
            </div>
            <span>Some figures are demo data.</span>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
