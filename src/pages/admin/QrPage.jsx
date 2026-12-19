import { useState } from 'react';
import { Printer, QrCode, ShieldOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAsync } from '../../hooks/useAsync';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { OfflineActionNotice } from '../../components/common/Banners';
import { useToast } from '../../context/ToastContext';
import { fetchQrOverview, generateQrCodes, revokeQr } from '../../services/adminService';
import { Badge, Button, Card, EmptyState, ErrorState, Modal, PageHeader, ResponsiveTable, SkeletonList } from '../../components/common/ui';
import { QrSettingsForm, RevokeReasonForm } from '../../components/verification/AdminForms';
import QrSticker from '../../components/parking/QrSticker';
import { formatDateTime, cn } from '../../utils/format';

export { QrSticker };

export default function QrPage() {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const online = useOnlineStatus();
  const { data, loading, error, reload } = useAsync(() => fetchQrOverview(), []);
  const [batch, setBatch] = useState(null); // { codes, settings }
  const [revoking, setRevoking] = useState(null);
  const zones = data || [];
  const byId = Object.fromEntries(zones.map((z) => [z.zone_id, z]));

  return (
    <div>
      <div className="no-print">
        <PageHeader icon={QrCode} title={t('qr.title')} subtitle={t('qr.subtitle')} />
        {!online ? <OfflineActionNotice messageKey="offline.adminUnavailable" className="mb-4" /> : null}
        {loading ? <SkeletonList rows={2} /> : null}
        {error ? <ErrorState error={error} onRetry={reload} /> : null}
        {data && zones.length === 0 ? <EmptyState icon={QrCode} title={t('qr.noLanes')} /> : null}
        {zones.length ? (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Card className="p-4 sm:p-5">
              <h2 className="mb-3 font-bold text-brand-deep">{t('qr.settingsTitle')}</h2>
              <fieldset disabled={!online}>
                <QrSettingsForm
                  zones={zones}
                  onGenerate={async (settings) => {
                    if (!online) return;
                    const codes = await generateQrCodes(settings.zoneIds);
                    setBatch({ codes, settings });
                    toast.success('qr.generated');
                    reload();
                  }}
                />
              </fieldset>
            </Card>
            <div>
              <h2 className="mb-2 font-bold text-brand-deep">{t('qr.statusTitle')}</h2>
              <ResponsiveTable
                caption={t('qr.statusTitle')}
                rows={zones}
                rowKey="zone_id"
                mobileTitle={(z) => z.name}
                columns={[
                  { key: 'name', header: t('admin.zone.name'), hideOnMobile: true, render: (z) => z.name },
                  { key: 'status', header: t('qr.status'), render: (z) => <Badge tone={z.qr_active ? 'ok' : 'neutral'}>{z.qr_active ? t('qr.active') : t('qr.none')}</Badge> },
                  { key: 'created', header: t('qr.created'), render: (z) => (z.qr_created_at ? formatDateTime(z.qr_created_at, i18n.language) : '—') },
                ]}
                actions={(z) =>
                  z.qr_active ? (
                    <Button variant="dangerOutline" size="sm" icon={ShieldOff} disabled={!online} onClick={() => setRevoking(z)}>
                      {t('qr.revoke')}
                    </Button>
                  ) : null
                }
              />
            </div>
          </div>
        ) : null}
      </div>

      {batch ? (
        <section className="mt-6">
          <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-brand-deep">{t('qr.sheetTitle', { count: batch.codes.length })}</h2>
              <p className="text-xs text-warn">{t('qr.onceWarning')}</p>
            </div>
            <Button icon={Printer} onClick={() => window.print()}>
              {t('qr.printSheet')}
            </Button>
          </div>
          <div className={cn('print-area flex flex-wrap justify-center gap-4 sm:justify-start')}>
            {batch.codes.flatMap((c) =>
              Array.from({ length: Number(batch.settings.copies) || 1 }).map((_, i) => (
                <QrSticker
                  key={`${c.zone_id}-${i}`}
                  token={c.token}
                  name={byId[c.zone_id]?.name || ''}
                  area={byId[c.zone_id]?.area || 'Sadar'}
                  size={batch.settings.size}
                  errorCorrection={batch.settings.errorCorrection}
                  includeArea={batch.settings.includeArea}
                  download={i === 0}
                />
              )),
            )}
          </div>
        </section>
      ) : null}

      <Modal open={Boolean(revoking)} onClose={() => setRevoking(null)} title={t('qr.revokeTitle', { name: revoking?.name || '' })} size="sm">
        <p className="mb-3 text-sm text-ink-soft">{t('qr.revokeExplain')}</p>
        <RevokeReasonForm
          submitLabel={t('qr.revoke')}
          onSave={async (reason) => {
            await revokeQr(revoking.zone_id, reason);
            toast.success('qr.revoked');
            setRevoking(null);
            reload();
          }}
        />
      </Modal>
    </div>
  );
}
