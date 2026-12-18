import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bike, Car, Check, MapPin, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { respondToParkingOffer } from '../../services/intelligenceService';
import { useToast } from '../../context/ToastContext';
import { errorMessageKey } from '../../utils/errorHandler';
import { Badge, Button } from '../common/ui';

const OFFER_TONES = { pending: 'warn', accepted: 'ok', rejected: 'neutral', withdrawn: 'neutral' };

/** Displays Lane Partner offers on a driver's parking request. */
export default function ParkingOffers({ offers = [], requestStatus, onChanged }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [busyId, setBusyId] = useState(null);

  if (!offers.length) {
    return <p className="mt-3 text-xs text-ink-muted">{t('requests.noOffersYet')}</p>;
  }

  const respond = async (offerId, accept) => {
    setBusyId(offerId);
    try {
      await respondToParkingOffer(offerId, accept);
      toast.success(accept ? 'requests.offerAccepted' : 'requests.offerRejected');
      onChanged?.();
    } catch (err) {
      toast.error(errorMessageKey(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mt-3 space-y-2 border-t border-surface-line/70 pt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t('requests.offersTitle', { count: offers.length })}</p>
      {offers.map((o) => {
        const z = o.parking_zones;
        const canRespond = o.status === 'pending' && ['open', 'offers_received'].includes(requestStatus);
        return (
          <div key={o.id} className="rounded-xl border border-surface-line bg-surface-bg/60 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <Link to={`/lane/${o.zone_id}`} className="font-semibold text-brand-deep hover:underline">
                  {z?.name || t('requests.verifiedLane')}
                </Link>
                {z ? (
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      {t(`areas.${z.area}`)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Bike className="h-3.5 w-3.5" aria-hidden="true" /> {z.capacity_2w}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Car className="h-3.5 w-3.5" aria-hidden="true" /> {z.capacity_4w}
                    </span>
                  </p>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                {o.estimated_price_inr !== null && o.estimated_price_inr !== undefined ? (
                  <Badge tone="brand">₹{o.estimated_price_inr}</Badge>
                ) : null}
                <Badge tone={OFFER_TONES[o.status] || 'neutral'}>{t(`requests.offerStatus.${o.status}`)}</Badge>
              </div>
            </div>
            {o.message ? <p className="mt-1.5 break-words text-xs text-ink-soft">{o.message}</p> : null}
            {canRespond ? (
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Button size="sm" icon={Check} loading={busyId === o.id} onClick={() => respond(o.id, true)}>
                  {t('requests.acceptOffer')}
                </Button>
                <Button size="sm" variant="outline" icon={X} loading={busyId === o.id} onClick={() => respond(o.id, false)}>
                  {t('requests.rejectOffer')}
                </Button>
              </div>
            ) : null}
          </div>
        );
      })}
      <p className="text-[11px] text-ink-muted">{t('requests.offerDisclaimer')}</p>
    </div>
  );
}
