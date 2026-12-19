import { useNavigate } from 'react-router-dom';
import { Bike, Car, Send } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useOffline } from '../../context/OfflineContext';
import { useToast } from '../../context/ToastContext';
import { useZodForm } from '../../hooks/useZodForm';
import { AREAS, parkingRequestSchema } from '../../utils/validation';
import { createParkingRequest } from '../../services/intelligenceService';
import { RadioCardGroup, SelectField, TextAreaField, TextField } from '../../components/forms/FormField';
import FormErrorSummary from '../../components/forms/FormErrorSummary';
import { Button, Card, PageHeader } from '../../components/common/ui';
import { OfflineActionNotice } from '../../components/common/Banners';

function defaultArrivalValue() {
  const d = new Date(Date.now() + 15 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Reverse Parking Request creation page (/request-parking). */
export default function RequestParking({ createFn = createParkingRequest }) {
  const { t } = useTranslation();
  const { configured, profile } = useAuth();
  const { online } = useOffline();
  const toast = useToast();
  const navigate = useNavigate();

  const form = useZodForm(parkingRequestSchema, {
    defaultValues: {
      area: 'Sitabuldi',
      locationNote: '',
      vehicle: profile?.preferred_vehicle || '2w',
      durationMinutes: '60',
      preferredArrival: defaultArrivalValue(),
      budgetInr: '',
      instructions: '',
    },
  });

  const onSubmit = form.submit(async (values) => {
    await createFn(values);
    toast.success('requests.created');
    navigate('/requests', { replace: true });
  });

  return (
    <div className="mx-auto max-w-2xl px-4 py-5">
      <PageHeader icon={Send} title={t('requests.newTitle')} subtitle={t('requests.newSubtitle')} />
      {!configured ? (
        <Card className="p-5">
          <p className="text-sm text-ink-soft">{t('demo.notConfigured')}</p>
        </Card>
      ) : (
        <Card className="p-4 sm:p-6">
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <OfflineActionNotice />
            <FormErrorSummary submitFailed={form.submitFailed} errorCount={form.errorCount} formError={form.formError} />
            <SelectField
              form={form}
              name="area"
              label={t('submission.area')}
              required
              options={AREAS.map((a) => ({ value: a, label: t(`areas.${a}`) }))}
            />
            <TextField
              form={form}
              name="locationNote"
              label={t('requests.locationNote')}
              optional
              maxLength={200}
              placeholder={t('requests.locationNotePlaceholder')}
            />
            <RadioCardGroup
              form={form}
              name="vehicle"
              label={t('vehicle.label')}
              required
              options={[
                { value: '2w', label: t('vehicle.2w'), icon: Bike },
                { value: '4w', label: t('vehicle.4w'), icon: Car },
              ]}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextField
                form={form}
                name="durationMinutes"
                type="number"
                inputMode="numeric"
                min={15}
                max={480}
                label={t('requests.durationLabel')}
                required
              />
              <TextField form={form} name="preferredArrival" type="datetime-local" label={t('requests.arrivalLabel')} required />
            </div>
            <TextField
              form={form}
              name="budgetInr"
              type="number"
              inputMode="numeric"
              min={0}
              max={5000}
              label={t('requests.budgetField')}
              optional
              placeholder="50"
            />
            <TextAreaField
              form={form}
              name="instructions"
              label={t('requests.instructionsLabel')}
              optional
              rows={2}
              maxLength={400}
              placeholder={t('requests.instructionsPlaceholder')}
            />
            <p className="text-xs text-ink-muted">{t('requests.offerDisclaimer')}</p>
            <Button type="submit" size="lg" className="w-full" disabled={!online} loading={form.formState.isSubmitting}>
              {t('requests.submit')}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
