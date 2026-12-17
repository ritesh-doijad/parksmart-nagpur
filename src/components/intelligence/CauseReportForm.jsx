import { useTranslation } from 'react-i18next';
import { useZodForm } from '../../hooks/useZodForm';
import { CAUSE_REASONS, causeReportSchema } from '../../utils/validation';
import { reportParkingCause } from '../../services/intelligenceService';
import { RadioCardGroup, TextAreaField } from '../forms/FormField';
import FormErrorSummary from '../forms/FormErrorSummary';
import { Button } from '../common/ui';
import { useToast } from '../../context/ToastContext';

/** Modal form allowing drivers or Lane Partners to report why a lane is busy. */
export default function CauseReportForm({ zone, onDone, reportFn = reportParkingCause }) {
  const { t } = useTranslation();
  const toast = useToast();
  const form = useZodForm(causeReportSchema, { defaultValues: { reason: '', description: '' } });

  const onSubmit = form.submit(async (values) => {
    await reportFn(zone.id, values.reason, values.description);
    toast.success('cause.reported');
    form.reset({ reason: '', description: '' });
    onDone?.();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <FormErrorSummary submitFailed={form.submitFailed} errorCount={form.errorCount} formError={form.formError} />
      <p className="text-sm text-ink-soft">{t('cause.formIntro', { name: zone.name })}</p>
      <RadioCardGroup
        form={form}
        name="reason"
        label={t('cause.reasonLabel')}
        required
        columns={2}
        options={CAUSE_REASONS.map((r) => ({ value: r, label: t(`cause.reasons.${r}`) }))}
      />
      <TextAreaField
        form={form}
        name="description"
        label={t('cause.descriptionLabel')}
        optional
        rows={2}
        maxLength={300}
        placeholder={t('cause.descriptionPlaceholder')}
      />
      <p className="text-xs text-ink-muted">{t('cause.communityDisclaimer')}</p>
      <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
        {t('cause.submit')}
      </Button>
    </form>
  );
}
