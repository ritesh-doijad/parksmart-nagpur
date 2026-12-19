import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Bike, Car, Clock3, Flag, Heart, LogIn, MapPin, Navigation, ParkingSquare, Share2, ShieldAlert, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useOffline } from '../../context/OfflineContext';
import { useToast } from '../../context/ToastContext';
import { AvailabilityBadge, LegalBadge, PartnerBadge, TrustBreakdown, VerifiedBadge } from './Badges';
import { Explanation } from './ZoneCard';
import { Badge, Button, Card, DemoBadge, Modal } from '../common/ui';
import GuestUpgradeModal from '../common/GuestUpgradeModal';
import ParkingReportForm from '../forms/ParkingReportForm';
import ComplaintForm from '../forms/ComplaintForm';
import CheckInPanel from './CheckInPanel';
import CauseDetector from '../intelligence/CauseDetector';
import DataReliabilityPanel from '../intelligence/DataReliabilityPanel';
import { buildDirectionsUrl } from '../../utils/url';
import { formatDistance } from '../../utils/distance';
import { formatTime12 } from '../../utils/legal';
import { can } from '../../utils/permissions';
import { fetchFavourites, fetchMyRecentReports, toggleFavouriteOfflineAware } from '../../services/parkingService';
import { signedPhotoUrls } from '../../services/contributorService';
import { checkReportAllowed } from '../../utils/antiSpam';
import { errorMessageKey, logError } from '../../utils/errorHandler';
import { cn } from '../../utils/format';

function useCooldown(userId, zoneId) {
  const [cooldown, setCooldown] = useState(0);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    fetchMyRecentReports(userId)
      .then((reports) => {
        const res = checkReportAllowed(reports, zoneId);
        if (active) setCooldown(res.ok ? 0 : res.retryAfterSec || 0);
      })
      .catch(() => active && setCooldown(0));
    return () => {
      active = false;
    };
  }, [userId, zoneId, tick]);
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const id = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(id);
  }, [cooldown]);
  return [cooldown, () => setTick((x) => x + 1)];
}

/**
 * Parking detail panel (bottom sheet on phones, side panel on desktop, full page on /lane/:id).
 * Legal verification and reported availability are always shown separately.
 */
export default function ZoneDetail({ item, onBack, vehicle = '2w', onChanged, standalone = false, qrToken = null }) {
  const Heading = standalone ? 'h1' : 'h2';
  const { t } = useTranslation();
  const { user, role } = useAuth();
  const { online, hasPendingReportForZone, refreshQueue } = useOffline();
  const toast = useToast();
  const { zone } = item;
  const [modal, setModal] = useState(null);
  const [favourite, setFavourite] = useState(false);
  const [favBusy, setFavBusy] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [cooldown, refreshCooldown] = useCooldown(user && role ? user.id : null, zone.id);
  const directions = buildDirectionsUrl(zone.latitude, zone.longitude, vehicle);
  const signedIn = Boolean(user && role);

  useEffect(() => {
    let active = true;
    if (zone.photo_url) signedPhotoUrls([zone.photo_url]).then((m) => active && setPhoto(m[zone.photo_url] || null)).catch(() => {});
    return () => {
      active = false;
    };
  }, [zone.photo_url]);

  useEffect(() => {
    if (!signedIn) return;
    fetchFavourites(user.id)
      .then((rows) => setFavourite((rows || []).some((r) => r.zone_id === zone.id)))
      .catch((e) => logError('favourites', e));
  }, [signedIn, user, zone.id]);

  const requireLogin = () => setModal('guest');

  const toggleFavourite = async () => {
    if (!signedIn) return requireLogin();
    setFavBusy(true);
    try {
      const nextFavourite = !favourite;
      const res = await toggleFavouriteOfflineAware({
        userId: user.id,
        zoneId: zone.id,
        zoneName: zone.name,
        nextFavourite,
      });
      setFavourite(nextFavourite);
      await refreshQueue();
      if (res?.queued) toast.success('offline.favQueuedToast');
      else toast.success(nextFavourite ? 'fav.added' : 'fav.removed');
    } catch (err) {
      toast.error(errorMessageKey(err));
    } finally {
      setFavBusy(false);
    }
  };

  const share = async () => {
    const url = `${window.location.origin}/lane/${zone.id}`;
    try {
      if (navigator.share) await navigator.share({ title: zone.name, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success('zone.linkCopied');
      }
    } catch {
      /* user cancelled */
    }
  };

  return (
    <div className={cn('flex min-w-0 flex-col', !standalone && 'h-full')}>
      {onBack ? (
        <button type="button" onClick={onBack} className="mb-3 flex min-h-[40px] items-center gap-1.5 self-start rounded-lg pr-2 text-sm font-semibold text-brand hover:text-brand-deep">
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          {t('common.back')}
        </button>
      ) : null}

      {photo ? (
        <img src={photo} alt={t('zone.photoAlt', { name: zone.name })} className="mb-4 aspect-[16/9] max-h-48 w-full rounded-2xl object-cover" loading="lazy" />
      ) : null}

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <Heading className="break-words text-lg font-bold leading-snug text-brand-deep">{zone.name}</Heading>
          <p className="mt-1 flex items-center gap-1.5 text-sm leading-snug text-ink-muted">
            <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">
              {t(`areas.${zone.area}`)}
              {item.distanceM !== null ? ` · ${t('rec.away', { distance: formatDistance(item.distanceM) })}` : ''}
            </span>
          </p>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <button
            type="button"
            onClick={toggleFavourite}
            disabled={favBusy}
            aria-pressed={favourite}
            aria-label={favourite ? t('fav.remove') : t('fav.add')}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-surface-line bg-white text-ink-soft transition hover:text-danger"
          >
            <Heart className={cn('h-5 w-5', favourite && 'fill-danger text-danger')} aria-hidden="true" />
          </button>
          <button type="button" onClick={share} aria-label={t('zone.share')} className="flex h-11 w-11 items-center justify-center rounded-xl border border-surface-line bg-white text-ink-soft transition hover:text-brand">
            <Share2 className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <VerifiedBadge />
        {zone.has_partner ? <PartnerBadge /> : null}
        {zone.is_demo ? <DemoBadge /> : null}
      </div>

      {zone.is_demo ? <p className="mt-3 rounded-xl bg-[#EEF2FF] px-3.5 py-2.5 text-xs leading-relaxed text-[#3730A3]">{t('demo.zoneNotice')}</p> : null}

      <div className="mt-4 grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2">
        <Card className="flex h-full min-w-0 flex-col p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">
            <Clock3 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('zone.legalStatus')}</span>
          </p>
          <div className="mt-2.5 min-w-0">
            <LegalBadge legal={item.legal} closed={item.closed} />
          </div>
          <p className="mt-2.5 text-sm leading-snug text-ink-soft">
            {zone.allowed_from && zone.allowed_to
              ? t('zone.hours', { from: formatTime12(zone.allowed_from), to: formatTime12(zone.allowed_to) })
              : t('legal.allDay')}
          </p>
          {item.closed && zone.closure_reason ? <p className="mt-1.5 text-xs leading-snug text-danger">{zone.closure_reason}</p> : null}
          <p className="mt-auto pt-2.5 text-[11px] leading-snug text-ink-muted">{t('zone.timezoneNote')}</p>
        </Card>
        <Card className="ps-card-cq flex h-full min-w-0 flex-col p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">
            <ParkingSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('zone.availability')}</span>
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 min-w-0">
            <AvailabilityBadge availability={item.availability} />
            {hasPendingReportForZone(zone.id) ? <Badge tone="warn">{t('offline.statusPending')}</Badge> : null}
          </div>
          <p className="mt-2.5 text-sm leading-snug text-ink-soft">
            {item.availability.status !== 'unknown'
              ? t('zone.reportedAgo', { count: Math.max(1, Math.round(item.availability.ageMinutes)) })
              : t('zone.availabilityNotConfirmed')}
          </p>
          {!online ? <p className="mt-1 text-[11px] font-medium text-warn">{t('offline.cachedNotice')}</p> : null}
          <div className="ps-capacity-grid mt-auto pt-2.5 text-sm font-medium text-ink">
            <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap">
              <Bike className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
              <span className="truncate">{t('zone.capacity2w', { count: zone.capacity_2w })}</span>
            </span>
            <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap">
              <Car className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
              <span className="truncate">{t('zone.capacity4w', { count: zone.capacity_4w })}</span>
            </span>
          </div>
        </Card>
      </div>

      <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-brand-mint/60 px-3.5 py-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
        <Explanation parts={item.explanation} className="leading-relaxed text-brand-deep" />
      </div>

      {zone.restrictions ? (
        <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-warn/25 bg-warn-soft/60 px-3.5 py-2.5 text-sm leading-relaxed text-ink">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
          <p className="min-w-0 break-words">{zone.restrictions}</p>
        </div>
      ) : null}
      {zone.road_notes ? <p className="mt-3 break-words px-0.5 text-sm leading-relaxed text-ink-soft">{zone.road_notes}</p> : null}

      <div className="mt-4 grid grid-cols-1 gap-2.5 xs:grid-cols-2">
        {directions ? (
          <a
            href={directions}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand px-4 font-semibold text-white shadow-sm transition hover:bg-brand-deep focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-2 xs:col-span-2"
          >
            <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
            {t('zone.directions')}
          </a>
        ) : null}
        <Button variant="secondary" onClick={() => (signedIn ? setModal('report') : requireLogin())} icon={signedIn ? ParkingSquare : LogIn} className="w-full text-center leading-tight">
          {t('zone.reportAvailability')}
        </Button>
        <Button variant="outline" onClick={() => (signedIn ? setModal('complaint') : requireLogin())} icon={Flag} className="w-full text-center leading-tight">
          {t('zone.reportIncorrect')}
        </Button>
      </div>

      <div className="mt-4">
        <CheckInPanel zone={zone} item={item} vehicle={vehicle} qrToken={qrToken} />
      </div>

      <div className="mt-4 space-y-3">
        <CauseDetector zone={zone} availabilityStatus={item.availability.status} />
        <DataReliabilityPanel zone={zone} />
      </div>

      <Card className="mt-4 p-4">
        <TrustBreakdown trust={item.trust} />
      </Card>

      {signedIn && can(role, 'partner.claim') && !zone.has_partner && role !== 'admin' ? (
        <p className="mt-4 text-center text-sm text-ink-muted">
          {t('partner.claimPrompt')}{' '}
          <Link to={`/partner/claim?zone=${zone.id}`} className="font-semibold text-brand underline-offset-2 hover:underline">
            {t('partner.claimLink')}
          </Link>
        </p>
      ) : null}

      <Modal open={modal === 'report'} onClose={() => setModal(null)} title={t('report.title')}>
        <ParkingReportForm
          zone={zone}
          cooldownSec={cooldown}
          onDone={() => {
            setModal(null);
            refreshCooldown();
            onChanged?.();
          }}
        />
      </Modal>
      <Modal open={modal === 'complaint'} onClose={() => setModal(null)} title={t('complaint.titleIncorrect')}>
        <ComplaintForm zone={zone} defaultCategory="wrong_info" onDone={() => setModal(null)} />
      </Modal>
      <GuestUpgradeModal open={modal === 'guest'} onClose={() => setModal(null)} />
    </div>
  );
}
