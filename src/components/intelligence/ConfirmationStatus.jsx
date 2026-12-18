import { useTranslation } from 'react-i18next';
import { Badge } from '../common/ui';

const STATUS_TONES = {
  open: 'warn',
  confirmed: 'ok',
  inconclusive: 'neutral',
  escalated: 'danger',
  resolved: 'ok',
};

/** Displays community confirmation vote counts and confidence without altering legal verification. */
export default function ConfirmationStatus({ confirmation }) {
  const { t } = useTranslation();
  if (!confirmation) return null;

  const total = (confirmation.yes_count || 0) + (confirmation.no_count || 0) + (confirmation.not_sure_count || 0);
  const confidence = Math.round(Number(confirmation.confidence || 0));

  return (
    <div className="space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone={STATUS_TONES[confirmation.status] || 'neutral'}>{t(`healing.status.${confirmation.status}`)}</Badge>
        {total > 0 ? <span className="font-semibold tabular-nums text-ink-soft">{t('healing.confidence', { pct: confidence })}</span> : null}
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-surface-bg px-2 py-1.5">
          <span className="block text-[11px] text-ink-muted">{t('healing.yes')}</span>
          <span className="font-bold tabular-nums text-ink">{confirmation.yes_count}</span>
        </div>
        <div className="rounded-lg bg-surface-bg px-2 py-1.5">
          <span className="block text-[11px] text-ink-muted">{t('healing.no')}</span>
          <span className="font-bold tabular-nums text-ink">{confirmation.no_count}</span>
        </div>
        <div className="rounded-lg bg-surface-bg px-2 py-1.5">
          <span className="block text-[11px] text-ink-muted">{t('healing.notSure')}</span>
          <span className="font-bold tabular-nums text-ink">{confirmation.not_sure_count}</span>
        </div>
      </div>
      {confirmation.status === 'confirmed' && confirmation.resolved_status ? (
        <p className="font-semibold text-ok">
          {t('healing.resultConfirmed', { status: t(`avail.${confirmation.resolved_status}`) })}
        </p>
      ) : null}
      {confirmation.status === 'inconclusive' ? <p className="text-ink-muted">{t('zone.availabilityNotConfirmed')}</p> : null}
    </div>
  );
}
