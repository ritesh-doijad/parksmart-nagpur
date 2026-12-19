import { useTranslation } from 'react-i18next';
import { useZodForm } from '../../hooks/useZodForm';
import { reportSchema } from '../../utils/validation';
import { submitAvailabilityReport } from '../../services/parkingService';
import { useAuth } from '../../context/AuthContext';
import { useOffline } from '../../context/OfflineContext';
import { RadioCardGroup, TextAreaField } from './FormField';
import FormErrorSummary from './FormErrorSummary';
import { Button } from '../common/ui';
import { useToast } from '../../context/ToastContext';

/** Availability report for one approved lane (queued offline when disconnected). */
export default function ParkingReportForm({ zone, onDone, cooldownSec = 0 }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { online, refreshQueue } = useOffline();
  const toast = useToast();
  const form = useZodForm(reportSchema, { defaultValues: { status: '', note: '' }, fieldMap: { status: 'status', note: 'note' } });

  const onSubmit = form.submit(async (values) => {
    const res = await submitAvailabilityReport({
      zoneId: zone.id,
      status: values.status,
      note: values.note,
      userId: user?.id || null,
      zoneName: zone.name,
    });
    await refreshQueue();
    toast.success(res?.queued ? 'offline.reportQueuedToast' : 'report.success');
    form.reset({ status: '', note: '' });
    onDone?.();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <FormErrorSummary submitFailed={form.submitFailed} errorCount={form.errorCount} formError={form.formError} />
      {!online ? (
        <p role="status" className="rounded-xl border border-warn/30 bg-warn-soft/80 px-3 py-2 text-xs font-medium text-ink">
          {t('offline.reportQueueHint')}
        </p>
      ) : null}
      <p className="text-sm text-ink-soft">{t('report.intro', { name: zone.name })}</p>
      <RadioCardGroup
        form={form}
        name="status"
        label={t('report.statusLabel')}
        required
        columns={2}
        options={[
          { value: 'available', label: t('avail.available'), description: t('report.availableHint') },
          { value: 'limited', label: t('avail.limited'), description: t('report.limitedHint') },
          { value: 'full', label: t('avail.full'), description: t('report.fullHint') },
          { value: 'unknown', label: t('avail.unknown'), description: t('report.unknownHint') },
        ]}
      />
      <TextAreaField form={form} name="note" label={t('report.noteLabel')} optional rows={2} maxLength={200} placeholder={t('report.notePlaceholder')} />
      <p className="text-xs text-ink-muted">{t('report.expiryNote')}</p>
      <Button type="submit" className="w-full" loading={form.formState.isSubmitting} disabled={cooldownSec > 0}>
        {cooldownSec > 0 ? t('report.cooldown', { seconds: cooldownSec }) : online ? t('report.submit') : t('offline.saveReportOffline')}
      </Button>
    </form>
  );
}
