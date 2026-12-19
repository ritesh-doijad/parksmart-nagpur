import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Award, CheckCircle2, ClipboardList, Clock, Download, PlusCircle, RefreshCw, Search as SearchIcon, Trash2, MapPin, QrCode, Printer, Eye, Radio, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useAsync } from '../../hooks/useAsync';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { fetchContributorQrZones, fetchMySubmissions, fetchSubmission, generateContributorQr, withdrawSubmission } from '../../services/contributorService';
import { Badge, Button, Card, DemoBadge, EmptyState, ErrorState, Modal, PageHeader, SkeletonList, StatCard, StatusBadge } from '../../components/common/ui';
import { OfflineActionNotice } from '../../components/common/Banners';
import QrSticker, { generateQrDataUrl, qrFileName } from '../../components/parking/QrSticker';
import ParkingSubmissionForm from '../../components/forms/ParkingSubmissionForm';
import { formatDateTime } from '../../utils/format';
import { isSubmissionEditableByContributor } from '../../utils/transitions';
import { checkSubmissionAllowed } from '../../utils/antiSpam';
import { errorMessageKey } from '../../utils/errorHandler';

export const SUBMISSION_TONES = { pending: 'warn', under_review: 'brand', needs_info: 'warn', approved: 'ok', rejected: 'danger' };

export function SubmissionStatusBadge({ status }) {
  const { t } = useTranslation();
  return <Badge tone={SUBMISSION_TONES[status] || 'neutral'}>{t(`submission.status.${status}`)}</Badge>;
}

export function ContributorDashboardPage() {
  const { t, i18n } = useTranslation();
  const { user, profile, configured } = useAuth();
  const online = useOnlineStatus();
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => fetchMySubmissions(user.id), [user.id]);
  const {
    data: qrZones,
    loading: qrLoading,
    error: qrError,
    reload: reloadQr,
  } = useAsync(() => (configured ? fetchContributorQrZones(user.id) : Promise.resolve([])), [configured, user.id]);
  const [qrBusyId, setQrBusyId] = useState(null);
  const [activeQr, setActiveQr] = useState(null); // { zone_id, token, name, area }
  const [previewOpen, setPreviewOpen] = useState(false);
  const [printingQr, setPrintingQr] = useState(null); // { zone_id, token, name, area, src }
  const [statusFilter, setStatusFilter] = useState('all');
  const [query, setQuery] = useState('');

  const list = useMemo(() => data || [], [data]);
  const count = (s) => list.filter((x) => x.status === s).length;
  const pendingCount = count('pending') + count('under_review') + count('needs_info');
  const approvedCount = count('approved');
  const points = approvedCount * 50 + list.length * 10;
  const limit = checkSubmissionAllowed(list);
  const firstName = (profile?.full_name || '').trim().split(/\s+/)[0];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter((s) => {
      if (statusFilter === 'pending' && !['pending', 'under_review', 'needs_info'].includes(s.status)) return false;
      if (statusFilter === 'approved' && s.status !== 'approved') return false;
      if (statusFilter === 'rejected' && s.status !== 'rejected') return false;
      if (q && !`${s.lane_name} ${s.area}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [list, statusFilter, query]);

  const resolveZoneToken = (z) => z.qr_token || (activeQr?.zone_id === z.zone_id ? activeQr.token : null);

  const handleViewQr = (z) => {
    const token = resolveZoneToken(z);
    if (!token) return;
    setActiveQr({ zone_id: z.zone_id, token, name: z.name, area: z.area });
    setPreviewOpen(true);
  };

  const handleDownloadQr = async (z) => {
    const token = z.token || resolveZoneToken(z);
    if (!token) return;
    try {
      const dataUrl = await generateQrDataUrl(token, { size: 'large' });
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = qrFileName(z.name);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      toast.error(errorMessageKey(err));
    }
  };

  const handlePrintQr = async (z) => {
    const token = z.token || resolveZoneToken(z);
    if (!token) return;
    try {
      const src = await generateQrDataUrl(token, { size: 'medium' });
      setPrintingQr({ zone_id: z.zone_id, token, name: z.name, area: z.area, src });
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => window.print());
      });
    } catch (err) {
      toast.error(errorMessageKey(err));
    }
  };

  const handleGenerateQr = async (z, confirmRegenerate = false) => {
    if (confirmRegenerate && !window.confirm(t('qr.regenerateConfirm'))) return;
    setQrBusyId(z.zone_id);
    try {
      const res = await generateContributorQr(z.zone_id);
      setActiveQr({ zone_id: z.zone_id, token: res.token, name: z.name, area: z.area });
      setPreviewOpen(true);
      toast.success('qr.generated');
      reloadQr();
    } catch (err) {
      toast.error(errorMessageKey(err));
    } finally {
      setQrBusyId(null);
    }
  };

  return (
    <>
      <div className="no-print mx-auto max-w-[1440px] space-y-5 px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[24px] font-semibold text-[#0F1F1A]">
              {firstName ? `${t('contrib.title')} · ${firstName}` : t('contrib.title')}
            </h1>
            <Badge tone="brand" icon={Award}>
              {points} pts
            </Badge>
          </div>
          <p className="mt-0.5 text-sm text-[#5F6F69]">{t('contrib.subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/map" className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E5E9E7] bg-white px-4 text-sm font-semibold text-[#0F1F1A] hover:border-[#0F5C4D]">
            <Radio className="h-4 w-4 text-[#0F5C4D]" aria-hidden="true" />
            {t('zone.reportAvailability')}
          </Link>
          <Link to="/contributor/new" className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F5C4D] px-4 text-sm font-semibold text-white hover:bg-[#123C35]">
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            {t('nav.suggest')}
          </Link>
        </div>
      </div>

      {!online ? (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          Offline mode — new edits require connection.
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard compact tone="green" label={t('contrib.stats.total')} value={list.length} icon={ClipboardList} hint="All submissions" />
        <StatCard compact tone="amber" label={t('contrib.stats.pending')} value={pendingCount} icon={Clock} hint="In review" />
        <StatCard compact tone="teal" label={t('contrib.stats.approved')} value={approvedCount} icon={CheckCircle2} hint="Live on map" />
        <StatCard compact tone="purple" label="Impact points" value={points} icon={Award} hint="Community score" />
      </div>

      {!limit.ok ? <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">{t('errors.submissionDaily')}</p> : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            ['all', 'All'],
            ['pending', t('contrib.stats.pending')],
            ['approved', t('contrib.stats.approved')],
            ['rejected', t('contrib.stats.rejected')],
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setStatusFilter(k)}
              className={`h-9 rounded-full border px-3 text-xs font-semibold transition ${
                statusFilter === k ? 'border-[#0F5C4D] bg-[#0F5C4D] text-white' : 'border-[#E5E9E7] bg-white text-[#5F6F69] hover:text-[#0F1F1A]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('map.searchPlaceholder')}
          aria-label={t('map.searchLabel')}
          className="h-9 w-full rounded-xl border border-[#E5E9E7] bg-white px-3 text-sm sm:w-64"
        />
      </div>

      {loading ? <SkeletonList rows={3} /> : null}
      {error ? <ErrorState error={error} onRetry={reload} /> : null}
      {data && list.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title={t('contrib.empty')}
          description={t('contrib.emptyHint')}
          action={
            <Link to="/contributor/new" className="inline-flex min-h-[44px] items-center rounded-xl bg-[#0F5C4D] px-4 text-sm font-semibold text-white">
              {t('nav.suggest')}
            </Link>
          }
        />
      ) : null}
      <ul className="space-y-2.5">
        {filtered.map((s) => (
          <li key={s.id}>
            <Link to={`/contributor/submissions/${s.id}`} className="block rounded-[12px] border border-[#E5E9E7] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:border-[#0F5C4D]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 truncate font-semibold text-[#0F1F1A]">{s.lane_name}</p>
                <div className="flex items-center gap-1.5">
                  {s.is_demo ? <DemoBadge /> : null}
                  <StatusBadge status={s.status} label={t(`submission.status.${s.status}`)} />
                </div>
              </div>
              <p className="mt-1 text-xs text-[#5F6F69]">
                {t(`areas.${s.area}`)} · {formatDateTime(s.created_at, i18n.language)}
              </p>
              {s.status === 'rejected' && s.rejection_reason ? (
                <p className="mt-2 break-words text-sm text-danger">
                  {t('submission.rejectionReason')}: {s.rejection_reason}
                </p>
              ) : null}
              {s.status === 'needs_info' ? <p className="mt-2 text-sm font-semibold text-warn">{t('submission.needsInfoCta')}</p> : null}
            </Link>
          </li>
        ))}
      </ul>

      {/* QR Sticker Section for approved contributor lanes */}
      <section className="mt-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-brand-deep">
              <QrCode className="h-5 w-5 text-brand-teal" aria-hidden="true" />
              {t('qr.contributorTitle')}
            </h2>
            <p className="text-xs text-ink-muted">{t('qr.contributorSubtitle')}</p>
          </div>
        </div>
        {qrLoading && !qrZones ? <SkeletonList rows={1} /> : null}
        {qrError ? <ErrorState error={qrError} onRetry={reloadQr} /> : null}
        {!qrLoading && !qrError && (qrZones || []).length === 0 ? (
          <Card className="p-4 text-sm text-ink-muted">{t('qr.contributorEmpty')}</Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {(qrZones || []).map((z) => {
              const token = resolveZoneToken(z);
              const hasToken = Boolean(z.qr_active && token);
              return (
                <Card key={z.zone_id} className="flex flex-col justify-between gap-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link to={`/lane/${z.zone_id}`} className="block truncate font-semibold text-brand-deep hover:underline">
                        {z.name}
                      </Link>
                      <p className="text-xs text-ink-muted">
                        {t(`areas.${z.area}`)}
                        {z.qr_created_at ? ` · ${formatDateTime(z.qr_created_at, i18n.language)}` : ''}
                      </p>
                    </div>
                    <Badge tone={hasToken ? 'ok' : 'neutral'}>{hasToken ? t('qr.active') : t('qr.none')}</Badge>
                  </div>

                  {hasToken ? (
                    <>
                      <div className="flex justify-center rounded-xl border border-[#E5E9E7] bg-[#F7FAF9] p-3">
                        <QrSticker token={token} name={z.name} area={z.area} size="small" />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" icon={Eye} onClick={() => handleViewQr(z)}>
                          {t('qr.view')}
                        </Button>
                        <Button size="sm" variant="outline" icon={Download} onClick={() => handleDownloadQr(z)}>
                          {t('qr.downloadPng')}
                        </Button>
                        <Button size="sm" variant="outline" icon={Printer} onClick={() => handlePrintQr(z)}>
                          {t('qr.printSticker')}
                        </Button>
                        <Button size="sm" variant="ghost" icon={RefreshCw} disabled={!online} loading={qrBusyId === z.zone_id} onClick={() => handleGenerateQr(z, true)}>
                          {t('qr.regenerate')}
                        </Button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-xs text-ink-muted">{t('qr.revokedNote')}</p>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" icon={QrCode} disabled={!online} loading={qrBusyId === z.zone_id} onClick={() => handleGenerateQr(z, false)}>
                          {t('qr.generate')}
                        </Button>
                      </div>
                    </>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <Modal open={previewOpen && Boolean(activeQr)} onClose={() => setPreviewOpen(false)} title={activeQr?.name || t('qr.contributorTitle')} size="sm">
        {activeQr ? (
          <div className="flex flex-col items-center gap-3">
            <div className="flex justify-center">
              <QrSticker token={activeQr.token} name={activeQr.name} area={activeQr.area} download />
            </div>
            <Button variant="outline" icon={Printer} className="w-full" onClick={() => handlePrintQr(activeQr)}>
              {t('qr.printSticker')}
            </Button>
          </div>
        ) : null}
      </Modal>
    </div>

      <div className="print-area print-single hidden print:flex">
        {printingQr ? (
          <QrSticker
            token={printingQr.token}
            name={printingQr.name}
            area={printingQr.area}
            size="medium"
            preloadedSrc={printingQr.src}
          />
        ) : null}
      </div>
    </>
  );
}

export function SuggestLanePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  return (
    <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6">
      <PageHeader icon={PlusCircle} title={t('submission.newTitle')} subtitle={t('submission.newSubtitle')} />
      <Card className="rounded-[12px] border-[#E5E9E7] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-6">
        <ParkingSubmissionForm
          userId={user.id}
          onSaved={() => {
            toast.success('submission.created');
            navigate('/contributor', { replace: true });
          }}
        />
      </Card>
    </div>
  );
}

export function SubmissionDetailPage() {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useAsync(() => fetchSubmission(id), [id]);

  const withdraw = async () => {
    if (!window.confirm(t('submission.withdrawConfirm'))) return;
    setBusy(true);
    try {
      await withdrawSubmission(id);
      toast.success('submission.withdrawn');
      navigate('/contributor', { replace: true });
    } catch (err) {
      toast.error(errorMessageKey(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-5">
      {loading ? <SkeletonList rows={2} /> : null}
      {error ? <ErrorState error={error} onRetry={reload} /> : null}
      {data ? (
        <>
          <PageHeader icon={SearchIcon} title={data.lane_name} subtitle={`${t(`areas.${data.area}`)} · ${formatDateTime(data.created_at, i18n.language)}`} actions={<SubmissionStatusBadge status={data.status} />} />
          {data.status === 'rejected' ? (
            <Card className="mb-4 border-danger/30 p-4">
              <p className="font-semibold text-danger">{t('submission.rejectionReason')}</p>
              <p className="mt-1 break-words text-sm text-ink">{data.rejection_reason}</p>
            </Card>
          ) : null}
          {data.status === 'approved' && data.approved_zone_id ? (
            <Card className="mb-4 border-ok/30 p-4">
              <p className="font-semibold text-ok">{t('submission.approvedNotice')}</p>
              <Link to={`/lane/${data.approved_zone_id}`} className="mt-2 inline-block text-sm font-semibold text-brand hover:underline">
                {t('submission.viewLane')}
              </Link>
            </Card>
          ) : null}
          {data.status === 'under_review' ? <p className="mb-4 rounded-xl bg-brand-mint/60 px-3 py-2 text-sm text-brand-deep">{t('submission.underReviewNotice')}</p> : null}
          {isSubmissionEditableByContributor(data.status) ? (
            <Card className="p-4 sm:p-6">
              <ParkingSubmissionForm
                userId={user.id}
                submission={data}
                onSaved={() => {
                  toast.success('submission.updated');
                  reload();
                }}
              />
              {!online ? <OfflineActionNotice messageKey="offline.submissionUnavailable" className="mt-4" /> : null}
              <Button variant="dangerOutline" className="mt-4 w-full" icon={Trash2} loading={busy} disabled={!online} onClick={withdraw}>
                {t('submission.withdraw')}
              </Button>
            </Card>
          ) : (
            <Card className="p-4 text-sm text-ink-soft">
              <dl className="grid grid-cols-2 gap-2">
                <dt>{t('submission.capacity2w')}</dt>
                <dd className="font-semibold text-ink">{data.capacity_2w}</dd>
                <dt>{t('submission.capacity4w')}</dt>
                <dd className="font-semibold text-ink">{data.capacity_4w}</dd>
              </dl>
              {data.observations ? <p className="mt-3 break-words">{data.observations}</p> : null}
            </Card>
          )}
        </>
      ) : null}
    </div>
  );
}
