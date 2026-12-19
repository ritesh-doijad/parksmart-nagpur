import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bike,
  Car,
  ClipboardList,
  Download,
  MessageSquareWarning,
  Radio,
  RefreshCw,
  ShieldCheck,
  Store,
  Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAsync } from '../../hooks/useAsync';
import { fetchComplaints, fetchDashboardStats, fetchSubmissionQueue } from '../../services/adminService';
import { fetchPublicZones } from '../../services/parkingService';
import { Button, Card, DemoBadge, ErrorState, Skeleton, StatCard, StatusBadge } from '../../components/common/ui';
import { AVAILABILITY_COLORS } from '../../components/parking/Badges';
import { formatDateTime, cn } from '../../utils/format';
import { downloadParkingGeoJson } from '../../utils/openData';

const C = { brand: '#0F5C4D', teal: '#18A999', deep: '#123C35', amber: '#F59E0B', red: '#DC2626', grey: '#94A3B8' };

export function ChartCard({ title, hint, children, className }) {
  return (
    <Card className={cn('flex flex-col rounded-[12px] border-[#E5E9E7] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]', className)}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="text-[14px] font-semibold text-[#0F1F1A]">{title}</h2>
        {hint ? <span className="truncate text-xs text-[#5F6F69]">{hint}</span> : null}
      </div>
      <div className="min-h-[240px] flex-1">{children}</div>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 min-[340px]:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Card key={i} className="min-h-[96px] rounded-[12px] border-[#E5E9E7] p-3.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-2 h-7 w-16" />
            <Skeleton className="mt-2 h-2.5 w-20" />
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-12 gap-4">
        <Card className="col-span-12 h-[300px] rounded-[12px] border-[#E5E9E7] p-4 lg:col-span-8">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-4 h-56 w-full" />
        </Card>
        <Card className="col-span-12 h-[300px] rounded-[12px] border-[#E5E9E7] p-4 lg:col-span-4">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="mx-auto mt-6 h-44 w-44 rounded-full" />
        </Card>
      </div>
    </div>
  );
}

export default function AdminDashboardPage() {
  const { t, i18n } = useTranslation();
  const [range, setRange] = useState('14d');
  const [exporting, setExporting] = useState(false);

  const handleExportGeoJson = async () => {
    setExporting(true);
    try {
      const zones = await fetchPublicZones();
      downloadParkingGeoJson(zones);
    } finally {
      setExporting(false);
    }
  };

  const { data, loading, error, reload } = useAsync(async () => {
    const [stats, submissions, complaints] = await Promise.all([
      fetchDashboardStats(),
      fetchSubmissionQueue(['pending', 'under_review', 'needs_info']).catch(() => []),
      fetchComplaints().catch(() => []),
    ]);
    return {
      stats,
      submissions: (submissions || []).slice(0, 5),
      complaints: (complaints || []).slice(0, 5),
    };
  }, []);

  const s = data?.stats;
  const short = (d) => d?.slice(5);

  const demandData = useMemo(() => {
    const list = s?.demand_trend || [];
    if (range === '1d') return list.slice(-1);
    if (range === '7d') return list.slice(-7);
    return list;
  }, [s?.demand_trend, range]);

  const availData = useMemo(
    () => (s?.availability_distribution || []).map((d) => ({ ...d, name: t(`avail.${d.status}`) })),
    [s?.availability_distribution, t],
  );
  const availTotal = useMemo(() => availData.reduce((sum, d) => sum + (Number(d.count) || 0), 0), [availData]);

  return (
    <div className="space-y-4 text-[14px] text-[#0F1F1A]">
      {/* Row 1: Header + Date filter + Refresh */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[20px] font-semibold leading-tight text-[#0F1F1A] sm:text-[24px]">{t('admin.dashboard.title')}</h1>
            {s?.includes_demo_data ? (
              <span title="Some figures come from the seed file" className="inline-flex text-[11px]">
                <DemoBadge />
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-[#5F6F69]">{t('admin.dashboard.subtitle')}</p>
        </div>
        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <div role="group" aria-label="Date range" className="inline-flex h-10 items-center rounded-xl border border-[#E5E9E7] bg-white p-0.5">
            {[
              ['1d', 'Today'],
              ['7d', '7d'],
              ['14d', '30d'],
            ].map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setRange(val)}
                className={cn(
                  'h-8 rounded-lg px-2.5 text-xs font-semibold transition focus-visible:ring-2 focus-visible:ring-brand-teal',
                  range === val ? 'bg-[#0F5C4D] text-white' : 'text-[#5F6F69] hover:text-[#0F1F1A]',
                )}
              >
                {lbl}
              </button>
            ))}
          </div>
          <Button variant="outline" size="sm" icon={Download} onClick={handleExportGeoJson} loading={exporting} className="hidden min-h-[40px] shrink-0 sm:inline-flex">
            GeoJSON
          </Button>
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={reload} loading={loading} className="min-h-[40px] shrink-0">
            Refresh
          </Button>
        </div>
      </div>

      {loading && !s ? <DashboardSkeleton /> : null}
      {error ? <ErrorState error={error} onRetry={reload} /> : null}

      {s ? (
        <>
          {/* Row 2: 8 KPI cards in 4x2 grid (2-col mobile >=340px, 1-col <340px) */}
          <div className="grid grid-cols-1 items-stretch gap-3 min-[340px]:grid-cols-2 lg:grid-cols-4 lg:gap-4">
            <StatCard compact tone="green" label={t('admin.dashboard.verifiedLanes')} value={s.verified_lanes} icon={ShieldCheck} hint="Approved & active" />
            <StatCard compact tone="teal" label={t('admin.dashboard.capacity2w')} value={s.capacity_2w} icon={Bike} hint="Two-wheeler bays" />
            <StatCard compact tone="blue" label={t('admin.dashboard.capacity4w')} value={s.capacity_4w} icon={Car} hint="Four-wheeler bays" />
            <StatCard
              compact
              tone="purple"
              label={t('admin.dashboard.liveReports')}
              value={s.live_reports}
              icon={Radio}
              hint="Active (30 min)"
              emptyHint="No live reports yet"
            />
            <Link to="/admin/verification" className="block h-full rounded-[12px] transition hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-brand-teal">
              <StatCard
                compact
                tone="amber"
                label={
                  <>
                    <span className="sm:hidden">Pending</span>
                    <span className="hidden sm:inline">{t('admin.dashboard.pendingSubmissions')}</span>
                  </>
                }
                value={s.pending_submissions}
                icon={ClipboardList}
                hint="Needs review"
                emptyHint="Queue clear"
                className="hover:border-amber-300"
              />
            </Link>
            <Link to="/admin/complaints" className="block h-full rounded-[12px] transition hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-brand-teal">
              <StatCard
                compact
                tone="red"
                label={
                  <>
                    <span className="sm:hidden">Complaints</span>
                    <span className="hidden sm:inline">{t('admin.dashboard.openComplaints')}</span>
                  </>
                }
                value={s.open_complaints}
                icon={MessageSquareWarning}
                hint="Needs action"
                emptyHint="No open complaints"
                className="hover:border-red-300"
              />
            </Link>
            <StatCard
              compact
              tone="teal"
              label={
                <>
                  <span className="sm:hidden">Contributors</span>
                  <span className="hidden sm:inline">{t('admin.dashboard.activeContributors')}</span>
                </>
              }
              value={s.active_contributors}
              icon={Users}
              hint={t('admin.dashboard.last30')}
            />
            <StatCard
              compact
              tone="slate"
              label={
                <>
                  <span className="sm:hidden">Partners</span>
                  <span className="hidden sm:inline">{t('admin.dashboard.activePartners')}</span>
                </>
              }
              value={s.active_partners}
              icon={Store}
              hint="Participating shops"
            />
          </div>

          {/* Row 3: 8-col Demand chart + 4-col Live availability donut */}
          <div className="grid grid-cols-12 gap-4">
            <ChartCard title={t('admin.charts.demand')} hint={t('admin.charts.demandHint')} className="col-span-12 min-h-[280px] lg:col-span-8">
              <div className="h-[220px] sm:h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={demandData} margin={{ top: 8, left: -16, right: 8, bottom: 0 }}>
                    <defs>
                      <linearGradient id="psTeal" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={C.teal} stopOpacity={0.22} />
                        <stop offset="95%" stopColor={C.teal} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E7" />
                    <XAxis dataKey="day" tickFormatter={short} fontSize={11} stroke="#5F6F69" />
                    <YAxis allowDecimals={false} fontSize={11} stroke="#5F6F69" />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area type="monotone" dataKey="searches" name={t('admin.charts.searches')} stroke={C.teal} fill="url(#psTeal)" strokeWidth={2} dot={false} />
                    <Area type="monotone" dataKey="checkins" name={t('admin.charts.checkins')} stroke={C.brand} fill="transparent" strokeWidth={2} dot={false} />
                    <Area type="monotone" dataKey="reports" name={t('admin.charts.reports')} stroke={C.amber} fill="transparent" strokeWidth={2} dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title={t('admin.charts.availability')} hint={t('admin.charts.availabilityHint')} className="col-span-12 min-h-[280px] lg:col-span-4">
              {availTotal === 0 ? (
                <p className="flex h-[220px] items-center justify-center text-sm text-[#5F6F69]">{t('admin.charts.noData')}</p>
              ) : (
                <div className="flex flex-col items-center justify-between gap-3">
                  <div className="relative h-[160px] w-[160px] sm:h-[184px] sm:w-[200px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={availData} dataKey="count" nameKey="name" innerRadius="58%" outerRadius="85%" paddingAngle={2}>
                          {availData.map((d) => (
                            <Cell key={d.status} fill={(AVAILABILITY_COLORS[d.status] || AVAILABILITY_COLORS.unknown).hex} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-xl font-bold tabular-nums text-[#0F1F1A]">{availTotal}</span>
                      <span className="text-[10px] uppercase tracking-wider text-[#5F6F69]">Zones</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-[#5F6F69]">
                    {availData.map((d) => (
                      <span key={d.status} className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: (AVAILABILITY_COLORS[d.status] || AVAILABILITY_COLORS.unknown).hex }} />
                        <span className="truncate">{d.name} ({d.count})</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </ChartCard>
          </div>

          {/* Below the fold: Recent pending submissions & Recent complaints */}
          <div className="grid grid-cols-12 gap-4 pt-2">
            <Card className="col-span-12 rounded-[12px] border-[#E5E9E7] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] lg:col-span-6">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-[#0F1F1A]">{t('admin.dashboard.pendingSubmissions')}</h2>
                <Link to="/admin/verification" className="text-xs font-semibold text-[#0F5C4D] hover:underline">
                  View all →
                </Link>
              </div>
              {data.submissions.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#5F6F69]">No pending submissions.</p>
              ) : (
                <ul className="divide-y divide-[#E5E9E7]">
                  {data.submissions.map((sub) => (
                    <li key={sub.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <Link to={`/admin/verification/${sub.id}`} className="block truncate font-medium text-[#0F1F1A] hover:text-[#0F5C4D] hover:underline">
                          {sub.lane_name}
                        </Link>
                        <p className="text-xs text-[#5F6F69]">
                          {t(`areas.${sub.area}`)} · {formatDateTime(sub.created_at, i18n.language)}
                        </p>
                      </div>
                      <StatusBadge status={sub.status} label={t(`submission.status.${sub.status}`)} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="col-span-12 rounded-[12px] border-[#E5E9E7] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] lg:col-span-6">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-[#0F1F1A]">{t('admin.dashboard.openComplaints')}</h2>
                <Link to="/admin/complaints" className="text-xs font-semibold text-[#0F5C4D] hover:underline">
                  View all →
                </Link>
              </div>
              {data.complaints.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#5F6F69]">No recent complaints.</p>
              ) : (
                <ul className="divide-y divide-[#E5E9E7]">
                  {data.complaints.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#0F1F1A]">{c.parking_zones?.name || t(`complaint.categories.${c.category}`)}</p>
                        <p className="truncate text-xs text-[#5F6F69]">
                          {c.description} · {formatDateTime(c.created_at, i18n.language)}
                        </p>
                      </div>
                      <StatusBadge status={c.status} label={t(`complaint.status.${c.status}`)} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
