import { useState } from 'react';
import { Bike, Car, CheckCircle2, Clock3, MapPin, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { updateParkingRequestStatus } from '../../services/intelligenceService';
import { useToast } from '../../context/ToastContext';
import { errorMessageKey } from '../../utils/errorHandler';
import { formatDateTime } from '../../utils/format';
import { Badge, Button, Card } from '../common/ui';
import ParkingOffers from './ParkingOffers';

const REQUEST_TONES = {
  open: 'brand',
  offers_received: 'warn',
  accepted: 'ok',
  completed: 'ok',
  cancelled: 'neutral',
  expired: 'neutral',
};

/** Card displaying one driver parking request and its incoming offers. */
export default function ParkingRequestCard({ request, onChanged }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const changeStatus = async (status) => {
    setBusy(true);
    try {
      await updateParkingRequestStatus(request.id, status);
      toast.success(status === 'cancelled' ? 'requests.cancelledToast' : 'requests.completedToast');
      onChanged?.();
    } catch (err) {
      toast.error(errorMessageKey(err));
    } finally {
      setBusy(false);
    }
  };

  const canCancel = ['open', 'offers_received', 'accepted'].includes(request.status);
  const canComplete = request.status === 'accepted';

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-bold text-brand-deep">
            <MapPin className="h-4 w-4 shrink-0 text-brand-teal" aria-hidden="true" />
            <span>{t(`areas.${request.area}`)}</span>
            {request.location_note ? <span className="truncate font-normal text-ink-soft">· {request.location_note}</span> : null}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1 font-semibold text-ink">
              {request.vehicle === '2w' ? <Bike className="h-3.5 w-3.5" aria-hidden="true" /> : <Car className="h-3.5 w-3.5" aria-hidden="true" />}
              {t(`vehicle.${request.vehicle}Short`)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
              {t('requests.durationMins', { count: request.duration_minutes })}
            </span>
            <span>{formatDateTime(request.preferred_arrival, i18n.language)}</span>
            {request.budget_inr !== null && request.budget_inr !== undefined ? <span>{t('requests.budgetLabel', { amount: request.budget_inr })}</span> : null}
          </p>
        </div>
        <Badge tone={REQUEST_TONES[request.status] || 'neutral'}>{t(`requests.status.${request.status}`)}</Badge>
      </div>

      {request.instructions ? <p className="mt-2 break-words text-sm text-ink-soft">{request.instructions}</p> : null}

      <ParkingOffers offers={request.parking_request_offers || []} requestStatus={request.status} onChanged={onChanged} />

      {canCancel || canComplete ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {canComplete ? (
            <Button size="sm" icon={CheckCircle2} loading={busy} onClick={() => changeStatus('completed')}>
              {t('requests.markCompleted')}
            </Button>
          ) : null}
          {canCancel ? (
            <Button size="sm" variant="outline" icon={XCircle} loading={busy} onClick={() => changeStatus('cancelled')}>
              {t('requests.cancel')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
