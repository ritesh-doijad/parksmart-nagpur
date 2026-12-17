import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock3, MapPin, QrCode, ShieldCheck, Sparkles } from 'lucide-react';
import { Button, Card } from '../../components/common/ui';

const STEPS = [
  {
    icon: MapPin,
    title: '1. Discover verified side lanes',
    body: 'Browse Sitabuldi, Dharampeth, and Sadar on an interactive map with 2W/4W capacity and distance.',
  },
  {
    icon: ShieldCheck,
    title: '2. Check legal status & Trust Score',
    body: 'See whether parking is legally permitted right now (IST) separately from live crowd availability.',
  },
  {
    icon: QrCode,
    title: '3. Park, scan QR & confirm',
    body: 'Check in via QR sticker, report real-time availability, and help keep Nagpur parking data accurate.',
  },
];

const BENEFITS = [
  'Authoritative legal verification — unverified lanes are never shown as legal parking.',
  '30-minute availability expiry prevents stale reports from misleading drivers.',
  'Explainable Trust Score (0–100) measures data reliability, not guaranteed space.',
  'Multilingual support in English, हिन्दी, and मराठी.',
];

export default function LandingPage() {
  return (
    <div className="bg-surface-bg">
      {/* Hero */}
      <section className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
        <div className="rounded-3xl border border-surface-line bg-white p-6 shadow-card sm:p-10">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-mint px-3 py-1 text-xs font-bold text-brand-deep">
            <Sparkles className="h-3.5 w-3.5 text-brand-teal" aria-hidden="true" />
            Discover. Verify. Park.
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-brand-deep sm:text-5xl">
            Find Smart. Park Easy.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink-soft sm:text-lg">
            ParkSmart Nagpur helps drivers discover legally verified, underutilised parking spaces in Nagpur&apos;s side lanes—keeping legal verification strictly separate from live community availability.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/register">
              <Button size="lg" icon={ArrowRight}>
                Get Started
              </Button>
            </Link>
            <Link to="/">
              <Button size="lg" variant="outline" icon={MapPin}>
                Explore Parking
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="mx-auto max-w-5xl px-4 pb-10">
        <h2 className="mb-4 text-xl font-bold text-brand-deep">How It Works</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {STEPS.map((s) => (
            <Card key={s.title} className="p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-mint text-brand">
                <s.icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-3 font-bold text-ink">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{s.body}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Benefits & Features */}
      <section className="mx-auto max-w-5xl px-4 pb-14">
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="p-6">
            <h2 className="flex items-center gap-2 text-lg font-bold text-brand-deep">
              <CheckCircle2 className="h-5 w-5 text-brand-teal" aria-hidden="true" />
              Key Benefits
            </h2>
            <ul className="mt-3 space-y-2.5 text-sm text-ink-soft">
              {BENEFITS.map((b) => (
                <li key={b} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden="true" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-6">
            <h2 className="flex items-center gap-2 text-lg font-bold text-brand-deep">
              <Clock3 className="h-5 w-5 text-brand-teal" aria-hidden="true" />
              Built for Nagpur
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">
              Connects drivers, local contributors, participating Lane Partners, and municipal administrators—with AI-assisted demand cause detection, reverse parking requests, and community data validation.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/scan" className="text-sm font-semibold text-brand hover:underline">
                Scan QR Sticker →
              </Link>
              <Link to="/privacy" className="ml-4 text-sm font-semibold text-ink-muted hover:underline">
                Privacy &amp; Legal Disclaimer
              </Link>
            </div>
          </Card>
        </div>
      </section>
    </div>
  );
}
