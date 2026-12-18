import { useState } from 'react';
import { BarChart3, CheckCircle2, Flag, Flame, Handshake, Send, ShieldAlert } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { useTranslation } from 'react-i18next';
import { useAsync } from '../../hooks/useAsync';
import {
  adminResolveConfirmation,
  adminReviewCauseReport,
  fetchAllCauseReports,
  fetchAllConfirmations,
  fetchAllParkingRequestsAdmin,
  fetchIntelligenceStats,
  updateParkingRequestStatus,
} from '../../services/intelligenceService';
import { AREAS, VEHICLES } from '../../utils/validation';
import { useToast } from '../../context/ToastContext';
import { errorMessageKey } from '../../utils/errorHandler';
import { formatDateTime } from '../../utils/format';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, SkeletonList, StatCard } from '../../components/common/ui';

export default function AdminIntelligencePage() {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const [area, setArea] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [days, setDays] = useState(30);
  const [busyId, setBusyId] = useState(null);

  const { data, loading, error, reload } = useAsync(async () => {
    const [stats, causes, confirmations, requests] = await Promise.all([
      fetchIntelligenceStats({ area: area || null, vehicle: vehicle || null, days }),
      fetchAllCauseReports(),
      fetchAllConfirmations(),
      fetchAllParkingRequestsAdmin(),
    ]);
    return { stats, causes: causes || [], confirmations: confirmations || [], requests: requests || [] };
  }, [area, vehicle, days]);

  const s = data?.stats;
  const successRate = s && s.total_confirmations > 0 ? Math.round((s.confirmed_count / s.total_confirmations) * 100) : 0;

  const toggleFlagCause = async (c) => {
    setBusyId(c.id);
    try {
      await adminReviewCauseReport(c.id, !c.is_flagged, c.is_flagged ? 'Unflagged' : 'Flagged by admin');
      toast.success('intelligence.causeUpdated');
      reload();
    } catch (err) {
      toast.error(errorMessageKey(err));
    } finally {
      setBusyId(null);
    }
  };

  const resolveConf = async (id, status) => {
    setBusyId(id);
    try {
      await adminResolveConfirmation(id, status, 'Resolved by admin');
      toast.success('intelligence.confirmationResolved');
      reload();
    } catch (err) {
      toast.error(errorMessageKey(err));
    } finally {
      setBusyId(null);
    }
  };

  const cancelRequest = async (id) => {
    setBusyId(id);
    try {
      await updateParkingRequestStatus(id, 'cancelled');
      toast.success('requests.cancelledToast');
      reload();
    } catch (err) {
      toast.error(errorMessageKey(err));
    } finally {
      setBusyId(null);
    }
  };

  const chartData = (s?.top_causes || []).map((c) => ({
    name: t(`cause.reasons.${c.reason}`),
    count: c.count,
  }));

  return (
    <div className="space-y-6">
      <PageHeader icon={BarChart3} title={t('intelligence.title')} subtitle={t('intelligence.subtitle')} />

      {/* Filters */}
      <Card className="flex flex-wrap items-center gap-3 p-4">
        <select
          aria-label={t('submission.area')}
          value={area}
          onChange={(e) => setArea(e.target.value)}
          className="min-h-[40px] rounded-xl border border-surface-line bg-white px-3 text-sm text-ink"
        >
          <option value="">{t('map.filters.allAreas')}</option>
          {AREAS.map((a) => (
            <option key={a} value={a}>
              {t(`areas.${a}`)}
            </option>
          ))}
        </select>
        <select
          aria-label={t('vehicle.label')}
          value={vehicle}
          onChange={(e) => setVehicle(e.target.value)}
          className="min-h-[40px] rounded-xl border border-surface-line bg-white px-3 text-sm text-ink"
        >
          <option value="">{t('intelligence.allVehicles')}</option>
          {VEHICLES.map((v) => (
            <option key={v} value={v}>
              {t(`vehicle.${v}`)}
            </option>
          ))}
        </select>
        <select
          aria-label={t('intelligence.dateRange')}
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="min-h-[40px] rounded-xl border border-surface-line bg-white px-3 text-sm text-ink"
        >
          <option value={7}>{t('intelligence.days7')}</option>
          <option value={30}>{t('intelligence.days30')}</option>
          <option value={90}>{t('intelligence.days90')}</option>
        </select>
      </Card>

      {loading ? <SkeletonList rows={3} /> : null}
      {error ? <ErrorState error={error} onRetry={reload} /> : null}

      {s ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <StatCard label={t('intelligence.totalCauses')} value={s.total_cause_reports} icon={Flame} />
            <StatCard label={t('intelligence.activeRequests')} value={s.active_requests} icon={Send} />
            <StatCard label={t('intelligence.totalOffers')} value={s.total_offers} icon={Handshake} />
            <StatCard label={t('intelligence.acceptedRequests')} value={s.accepted_requests} icon={CheckCircle2} />
            <StatCard label={t('intelligence.pendingConfirmations')} value={s.pending_confirmations} icon={ShieldAlert} tone="warn" />
            <StatCard label={t('intelligence.successRate')} value={`${successRate}%`} icon={BarChart3} />
          </div>

          <Card className="p-4">
            <h2 className="text-sm font-bold text-brand-deep">{t('intelligence.causesChartTitle')}</h2>
            {chartData.length === 0 ? (
              <p className="mt-3 text-sm text-ink-muted">{t('intelligence.noChartData')}</p>
            ) : (
              <div className="mt-3 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#DCE5E1" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#1C6B57" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          {/* Data Validation / Self-Healing Queue */}
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-bold text-brand-deep">{t('intelligence.validationTitle')}</h2>
            {data.confirmations.length === 0 ? (
              <EmptyState icon={ShieldAlert} title={t('intelligence.noConfirmations')} />
            ) : (
              <div className="space-y-2">
                {data.confirmations.slice(0, 10).map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-line p-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">{c.parking_zones?.name || c.zone_id}</p>
                      <p className="text-xs text-ink-muted">
                        {t(`healing.status.${c.status}`)} · Y:{c.yes_count} N:{c.no_count} ?:{c.not_sure_count} · {formatDateTime(c.created_at, i18n.language)}
                      </p>
                    </div>
                    {['open', 'escalated', 'inconclusive'].includes(c.status) ? (
                      <div className="flex gap-2">
                        <Button size="sm" variant="secondary" loading={busyId === c.id} onClick={() => resolveConf(c.id, c.proposed_status)}>
                          {t('intelligence.confirmProposed', { status: t(`avail.${c.proposed_status}`) })}
                        </Button>
                        <Button size="sm" variant="outline" loading={busyId === c.id} onClick={() => resolveConf(c.id, 'unknown')}>
                          {t('intelligence.markUnknown')}
                        </Button>
                      </div>
                    ) : (
                      <Badge tone="ok">{t(`healing.status.${c.status}`)}</Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Cause Reports Moderation */}
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-bold text-brand-deep">{t('intelligence.causesModerationTitle')}</h2>
            {data.causes.length === 0 ? (
              <EmptyState icon={Flame} title={t('intelligence.noCauses')} />
            ) : (
              <div className="space-y-2">
                {data.causes.slice(0, 10).map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-line p-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">
                        {c.parking_zones?.name || c.zone_id} — {t(`cause.reasons.${c.reason}`)}
                      </p>
                      {c.description ? <p className="text-xs text-ink-soft">{c.description}</p> : null}
                      <p className="text-xs text-ink-muted">{formatDateTime(c.created_at, i18n.language)}</p>
                    </div>
                    <Button size="sm" variant={c.is_flagged ? 'outline' : 'dangerOutline'} icon={Flag} loading={busyId === c.id} onClick={() => toggleFlagCause(c)}>
                      {c.is_flagged ? t('intelligence.unflag') : t('intelligence.flag')}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Parking Requests Monitoring */}
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-bold text-brand-deep">{t('intelligence.requestsTitle')}</h2>
            {data.requests.length === 0 ? (
              <EmptyState icon={Send} title={t('intelligence.noRequests')} />
            ) : (
              <div className="space-y-2">
                {data.requests.slice(0, 10).map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-line p-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">
                        {t(`areas.${r.area}`)} · {t(`vehicle.${r.vehicle}Short`)} · {t('requests.durationMins', { count: r.duration_minutes })}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {t(`requests.status.${r.status}`)} · {formatDateTime(r.created_at, i18n.language)}
                      </p>
                    </div>
                    {['open', 'offers_received'].includes(r.status) ? (
                      <Button size="sm" variant="dangerOutline" loading={busyId === r.id} onClick={() => cancelRequest(r.id)}>
                        {t('requests.cancel')}
                      </Button>
                    ) : (
                      <Badge tone="neutral">{t(`requests.status.${r.status}`)}</Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      ) : null}
    </div>
  );
}
