import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Inbox, PlusCircle, Send } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useAsync } from '../../hooks/useAsync';
import { fetchMyParkingRequests, subscribeToParkingRequests } from '../../services/intelligenceService';
import { EmptyState, ErrorState, PageHeader, SkeletonList } from '../../components/common/ui';
import ParkingRequestCard from '../../components/intelligence/ParkingRequestCard';

/** Driver's Reverse Parking Requests & incoming offers dashboard (/requests). */
export default function RequestDashboard() {
  const { t } = useTranslation();
  const { user, configured } = useAuth();
  const { data: requests, loading, error, reload } = useAsync(
    () => (configured && user ? fetchMyParkingRequests(user.id) : Promise.resolve([])),
    [configured, user?.id],
  );

  useEffect(() => {
    if (!configured || !user) return undefined;
    return subscribeToParkingRequests(reload);
  }, [configured, user, reload]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-5">
      <PageHeader
        icon={Send}
        title={t('requests.dashboardTitle')}
        subtitle={t('requests.dashboardSubtitle')}
        actions={
          <Link to="/request-parking" className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-deep">
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            {t('nav.requestParking')}
          </Link>
        }
      />
      {loading ? <SkeletonList rows={3} /> : null}
      {error ? <ErrorState error={error} onRetry={reload} /> : null}
      {requests && requests.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={t('requests.empty')}
          description={t('requests.emptyHint')}
          action={
            <Link to="/request-parking" className="inline-flex min-h-[44px] items-center rounded-xl bg-brand px-4 text-sm font-semibold text-white">
              {t('nav.requestParking')}
            </Link>
          }
        />
      ) : null}
      <div className="space-y-3">
        {(requests || []).map((req) => (
          <ParkingRequestCard key={req.id} request={req} onChanged={reload} />
        ))}
      </div>
    </div>
  );
}
