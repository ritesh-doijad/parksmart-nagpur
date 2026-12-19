import { useTranslation } from 'react-i18next';
import { useZodForm } from '../../hooks/useZodForm';
import { profileSchema, deleteAccountSchema } from '../../utils/validation';
import { updateProfile, deleteMyAccount } from '../../services/authService';
import { TextField, SelectField, RadioCardGroup } from './FormField';
import FormErrorSummary from './FormErrorSummary';
import { Button } from '../common/ui';
import { useToast } from '../../context/ToastContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { OfflineActionNotice } from '../common/Banners';
import { setLanguage, SUPPORTED_LANGUAGES } from '../../i18n';
import { Bike, Car } from 'lucide-react';

/** Driver / contributor / partner profile (role is NOT editable here). */
export function ProfileForm({ userId, profile, onSaved }) {
  const { t } = useTranslation();
  const toast = useToast();
  const online = useOnlineStatus();
  const form = useZodForm(profileSchema, {
    defaultValues: {
      fullName: profile?.full_name || '',
      phone: profile?.phone || '',
      preferredVehicle: profile?.preferred_vehicle || '2w',
      preferredLanguage: profile?.preferred_language || 'en',
    },
  });
  const onSubmit = form.submit(async (values) => {
    await updateProfile(userId, values);
    setLanguage(values.preferredLanguage);
    toast.success('profile.saved');
    form.reset(values);
    onSaved?.();
  });
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {!online ? <OfflineActionNotice /> : null}
      <FormErrorSummary submitFailed={form.submitFailed} errorCount={form.errorCount} formError={form.formError} />
      <TextField form={form} name="fullName" label={t('auth.fullName')} required autoComplete="name" />
      <TextField form={form} name="phone" type="tel" label={t('auth.mobile')} optional inputMode="numeric" maxLength={10} autoComplete="tel-national" hint={t('auth.mobileHint')} />
      <RadioCardGroup
        form={form}
        name="preferredVehicle"
        label={t('profile.preferredVehicle')}
        required
        options={[
          { value: '2w', label: t('vehicle.2w'), icon: Bike },
          { value: '4w', label: t('vehicle.4w'), icon: Car },
        ]}
      />
      <SelectField
        form={form}
        name="preferredLanguage"
        label={t('profile.preferredLanguage')}
        required
        options={SUPPORTED_LANGUAGES.map((l) => ({ value: l.code, label: l.label }))}
      />
      <Button type="submit" loading={form.formState.isSubmitting} disabled={!online || !form.formState.isDirty}>
        {t('common.saveChanges')}
      </Button>
    </form>
  );
}

export function DeleteAccountForm({ onDeleted }) {
  const { t } = useTranslation();
  const online = useOnlineStatus();
  const form = useZodForm(deleteAccountSchema, { defaultValues: { confirmText: '' } });
  const onSubmit = form.submit(async () => {
    if (!online) return;
    await deleteMyAccount();
    onDeleted?.();
  });
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {!online ? <OfflineActionNotice /> : null}
      <FormErrorSummary submitFailed={form.submitFailed} errorCount={form.errorCount} formError={form.formError} />
      <p className="text-sm text-ink-soft">{t('profile.deleteExplain')}</p>
      <TextField form={form} name="confirmText" label={t('profile.deleteTypeLabel')} required autoComplete="off" placeholder="DELETE" />
      <Button type="submit" variant="danger" className="w-full" disabled={!online} loading={form.formState.isSubmitting}>
        {t('profile.deleteConfirmButton')}
      </Button>
    </form>
  );
}
