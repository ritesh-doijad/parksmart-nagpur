import { useState } from 'react';
import { Flame, MessageSquarePlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useAsync } from '../../hooks/useAsync';
import { fetchZoneCauses, summarizeZoneCauses } from '../../services/intelligenceService';
import { Badge, Button, Card, Modal } from '../common/ui';
import GuestUpgradeModal from '../common/GuestUpgradeModal';
import CauseBreakdown from './CauseBreakdown';
import CauseReportForm from './CauseReportForm';
import { formatDateTime } from '../../utils/format';

const CONFIDENCE_TONES = {
  high: 'warn',
  medium: 'brand',
  low: 'neutral',
  none: 'neutral',
};

/**
 * AI-assisted Parking Cause Detector panel for a verified lane.
 * Always labels community-reported causes separately from admin-verified info.
 */
export default function CauseDetector({ zone, availabilityStatus = 'unknown' }) {
  const { t, i18n } = useTranslation();
  const { configured, user, role } = useAuth();
  const [open, setOpen] = useState(false);
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const { data: reports, reload } = useAsync(() => fetchZoneCauses(zone.id), [zone.id]);
  const summary = summarizeZoneCauses(reports || []);
  const signedIn = Boolean(user && role);

  const onReportClick = () => {
    if (!signedIn) {
      setGuestModalOpen(true);
      return;
    }
    setOpen(true);
  };

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-bold text-brand-deep">
          <Flame className="h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
          <span>{t('cause.title')}</span>
        </p>
        {summary.topReason ? (
          <Badge tone={CONFIDENCE_TONES[summary.confidence]}>
            {t(`cause.confidence.${summary.confidence}`)}
          </Badge>
        ) : availabilityStatus === 'full' || availabilityStatus === 'limited' ? (
          <Badge tone="warn">{t('cause.highDemand')}</Badge>
        ) : null}
      </div>

      {summary.topReason ? (
        <div className="mt-2.5">
          <p className="text-sm font-semibold text-ink">
            {t('cause.reasonPrefix')}: {t(`cause.reasons.${summary.topReason}`)}
          </p>
          <p className="mt-1 text-xs text-ink-soft">
            {t('cause.basedOn', { count: summary.totalReports })} · {t('cause.lastUpdated', { time: formatDateTime(summary.lastReportedAt, i18n.language) })}
          </p>
          <CauseBreakdown breakdown={summary.breakdown} total={summary.totalReports} />
        </div>
      ) : (
        <p className="mt-2 text-xs text-ink-muted">{t('cause.none')}</p>
      )}

      <p className="mt-2.5 text-[11px] text-ink-muted">{t('cause.communityDisclaimer')}</p>

      {configured ? (
        <Button variant="outline" size="sm" icon={MessageSquarePlus} className="mt-3 w-full" onClick={onReportClick}>
          {t('cause.reportCta')}
        </Button>
      ) : null}

      <Modal open={open} onClose={() => setOpen(false)} title={t('cause.modalTitle')}>
        <CauseReportForm
          zone={zone}
          onDone={() => {
            setOpen(false);
            reload();
          }}
        />
      </Modal>
      <GuestUpgradeModal open={guestModalOpen} onClose={() => setGuestModalOpen(false)} />
    </Card>
  );
}
