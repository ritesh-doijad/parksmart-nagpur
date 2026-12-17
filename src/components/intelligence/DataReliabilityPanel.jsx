import { ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useAsync } from '../../hooks/useAsync';
import { fetchMyConfirmationResponse, fetchZoneConfirmations } from '../../services/intelligenceService';
import { Card } from '../common/ui';
import ConfirmationPrompt from './ConfirmationPrompt';
import ConfirmationStatus from './ConfirmationStatus';

/**
 * Self-Healing Parking Data panel for a lane.
 * Shows active/recent conflict validations and lets signed-in users confirm availability.
 */
export default function DataReliabilityPanel({ zone }) {
  const { t } = useTranslation();
  const { configured, user, role } = useAuth();
  const signedIn = Boolean(user && role);

  const { data, reload } = useAsync(async () => {
    if (!configured) return null;
    const list = await fetchZoneConfirmations(zone.id);
    const latest = list?.[0] || null;
    const myResponse = latest && signedIn ? await fetchMyConfirmationResponse(latest.id, user.id) : null;
    return { latest, myResponse };
  }, [configured, zone.id, signedIn, user?.id]);

  const latest = data?.latest;
  if (!latest) return null;

  return (
    <Card className="p-4">
      <p className="flex items-center gap-1.5 text-sm font-bold text-brand-deep">
        <ShieldAlert className="h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
        <span>{t('healing.panelTitle')}</span>
      </p>
      <p className="mt-1 text-xs text-ink-soft">
        {t('healing.previousStatus', { status: t(`avail.${latest.previous_status}`) })} · {t('healing.conflictDetected')}
      </p>
      <div className="mt-3 space-y-3">
        {signedIn ? <ConfirmationPrompt zone={zone} confirmation={latest} myResponse={data?.myResponse} onDone={reload} /> : null}
        <ConfirmationStatus confirmation={latest} />
      </div>
      <p className="mt-2.5 text-[11px] text-ink-muted">{t('healing.legalSeparateNote')}</p>
    </Card>
  );
}
