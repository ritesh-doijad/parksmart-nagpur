import { useEffect, useState } from 'react';
import { Bell, Smartphone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { fetchNotificationPreferences, saveNotificationPreferences } from '../../services/authService';
import { errorMessageKey } from '../../utils/errorHandler';
import { Button, Card, PageHeader, SkeletonList } from '../../components/common/ui';

const DEFAULT_PREFS = {
  submissions: true,
  complaints: true,
  status_changes: true,
  summaries: true,
  in_app: true,
  browser_push: false,
  email: false,
  sound: false,
};

export default function NotificationPreferencesPage() {
  const { t } = useTranslation();
  const { user, configured } = useAuth();
  const toast = useToast();
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!configured || !user) {
      setLoading(false);
      return;
    }
    let active = true;
    fetchNotificationPreferences(user.id)
      .then((row) => active && row && setPrefs({ ...DEFAULT_PREFS, ...row }))
      .catch(() => {})
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [configured, user]);

  const toggle = (key) => setPrefs((p) => ({ ...p, [key]: !p[key] }));

  const enableBrowserPush = async () => {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      setPrefs((p) => ({ ...p, browser_push: true }));
      toast.success('notif.pushEnabled');
    } else {
      toast.error('notif.pushDenied');
    }
  };

  const save = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await saveNotificationPreferences(user.id, prefs);
      toast.success('notif.prefsSaved');
    } catch (err) {
      toast.error(errorMessageKey(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-5">
      <PageHeader icon={Bell} title={t('notif.preferencesTitle')} subtitle={t('notif.preferencesSubtitle')} />
      {loading ? (
        <SkeletonList rows={2} />
      ) : (
        <div className="space-y-4">
          <Card className="p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-bold text-brand-deep">{t('notif.categoriesTitle')}</h2>
            <div className="space-y-2.5">
              {[
                ['submissions', 'notif.catSubmissions'],
                ['complaints', 'notif.catComplaints'],
                ['status_changes', 'notif.catStatus'],
                ['summaries', 'notif.catSummaries'],
              ].map(([key, labelKey]) => (
                <label key={key} className="flex min-h-[40px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E5E9E7] px-3 py-2">
                  <span className="text-sm font-medium text-[#0F1F1A]">{t(labelKey)}</span>
                  <input type="checkbox" checked={prefs[key]} onChange={() => toggle(key)} className="h-5 w-5 accent-[#0F5C4D]" />
                </label>
              ))}
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-bold text-brand-deep">{t('notif.channelsTitle')}</h2>
            <div className="space-y-2.5">
              {[
                ['in_app', 'notif.chanInApp'],
                ['sound', 'notif.chanSound'],
                ['email', 'notif.chanEmail'],
              ].map(([key, labelKey]) => (
                <label key={key} className="flex min-h-[40px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E5E9E7] px-3 py-2">
                  <span className="text-sm font-medium text-[#0F1F1A]">{t(labelKey)}</span>
                  <input type="checkbox" checked={prefs[key]} onChange={() => toggle(key)} className="h-5 w-5 accent-[#0F5C4D]" />
                </label>
              ))}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E9E7] px-3 py-2">
                <span className="text-sm font-medium text-[#0F1F1A]">{t('notif.chanPush')}</span>
                {prefs.browser_push ? (
                  <input type="checkbox" checked={prefs.browser_push} onChange={() => toggle('browser_push')} className="h-5 w-5 accent-[#0F5C4D]" />
                ) : (
                  <Button size="sm" variant="outline" icon={Smartphone} onClick={enableBrowserPush}>
                    {t('notif.enablePush')}
                  </Button>
                )}
              </div>
            </div>
          </Card>

          <Button size="lg" className="w-full" loading={saving} onClick={save}>
            {t('common.saveChanges')}
          </Button>
        </div>
      )}
    </div>
  );
}
