import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import i18n, { setLanguage } from '../../src/i18n';
import { __resetOfflineStoreForTests, getSyncQueue } from '../../src/offline/db';
import * as parkingService from '../../src/services/parkingService';
import { OfflineProvider } from '../../src/context/OfflineContext';
import { MockAuthProvider } from '../../src/context/AuthContext';
import { ToastProvider } from '../../src/context/ToastContext';
import ExplorePage from '../../src/pages/guest/ExplorePage';
import ZoneDetail from '../../src/components/parking/ZoneDetail';
import ParkingReportForm from '../../src/components/forms/ParkingReportForm';
import ParkingSubmissionForm from '../../src/components/forms/ParkingSubmissionForm';
import { currentAvailability } from '../../src/utils/trust';
import { scoreZone } from '../../src/utils/recommend';

vi.mock('../../src/components/map/ParkingMap', () => ({
  default: () => <div data-testid="mock-parking-map" />,
}));

globalThis.ResizeObserver =
  globalThis.ResizeObserver ||
  class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };

function setNavigatorOnline(value) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value,
  });
}

function renderWithProviders(ui, { role = 'driver', user = { id: 'driver-1', email: 'driver@test.local' } } = {}) {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <MockAuthProvider value={{ role, user, profile: { id: user?.id, role, full_name: 'Test Driver' } }}>
          <OfflineProvider>{ui}</OfflineProvider>
        </MockAuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  await __resetOfflineStoreForTests();
  await setLanguage('en');
  await i18n.changeLanguage('en');
  setNavigatorOnline(true);
});

afterEach(() => {
  vi.restoreAllMocks();
  setNavigatorOnline(true);
});

describe('offline-first parking workflows (online -> offline -> online)', () => {
  it('marks stale availability older than 30 minutes as unknown (never live)', () => {
    const fortyMinutesAgo = new Date(Date.now() - 40 * 60 * 1000).toISOString();
    expect(currentAvailability('available', fortyMinutesAgo)).toMatchObject({ status: 'unknown', stale: true });

    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    expect(currentAvailability('available', fiveMinutesAgo)).toMatchObject({ status: 'available', stale: false });
  });

  it('queues availability report while offline and synchronises automatically on reconnect', async () => {
    const user = userEvent.setup();
    const reportSpy = vi.spyOn(parkingService, 'reportAvailability').mockResolvedValue({ ok: true });
    vi.spyOn(parkingService, 'fetchPublicZones').mockResolvedValue([]);
    vi.spyOn(parkingService, 'fetchZoneStatus').mockResolvedValue({});

    setNavigatorOnline(false);
    await act(async () => {
      window.dispatchEvent(new Event('offline'));
    });

    renderWithProviders(<ParkingReportForm zone={{ id: 'zone-1', name: 'Sitabuldi East' }} />);

    expect(await screen.findByText(/your report will be queued locally/i)).toBeInTheDocument();
    await user.click(screen.getByText('Available'));
    await user.click(screen.getByRole('button', { name: /save report offline/i }));

    await waitFor(async () => {
      const q = await getSyncQueue('driver-1');
      expect(q).toHaveLength(1);
      expect(q[0].type).toBe('report_availability');
      expect(q[0].payload.zoneId).toBe('zone-1');
    });
    expect(reportSpy).not.toHaveBeenCalled();

    setNavigatorOnline(true);
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => {
      expect(reportSpy).toHaveBeenCalledWith('zone-1', 'available', '');
    });
    await waitFor(async () => {
      expect(await getSyncQueue('driver-1')).toHaveLength(0);
    });
  });

  it('renders cached zones offline on ExplorePage with local search & offline timestamp notice', async () => {
    const user = userEvent.setup();
    const zoneList = [
      {
        id: 'z-sita',
        name: 'Variety Square Lane',
        area: 'Sitabuldi',
        latitude: 21.1458,
        longitude: 79.0882,
        capacity_2w: 30,
        capacity_4w: 10,
        allowed_from: '08:00',
        allowed_to: '22:00',
        verification_status: 'approved',
        is_active: true,
        is_demo: false,
      },
      {
        id: 'z-sadar',
        name: 'Residency Road Pocket',
        area: 'Sadar',
        latitude: 21.158,
        longitude: 79.08,
        capacity_2w: 20,
        capacity_4w: 5,
        allowed_from: '08:00',
        allowed_to: '22:00',
        verification_status: 'approved',
        is_active: true,
        is_demo: false,
      },
    ];
    vi.spyOn(parkingService, 'fetchPublicZones').mockResolvedValue(zoneList);
    vi.spyOn(parkingService, 'fetchZoneStatus').mockResolvedValue({});
    vi.spyOn(parkingService, 'subscribeToZoneChanges').mockReturnValue(() => {});
    vi.spyOn(parkingService, 'fetchFavourites').mockResolvedValue([]);
    vi.spyOn(parkingService, 'fetchOpenSession').mockResolvedValue(null);

    setNavigatorOnline(false);
    renderWithProviders(<ExplorePage />);

    const listRadio = await screen.findByRole('radio', { name: 'List' });
    await user.click(listRadio);

    expect((await screen.findAllByText('Variety Square Lane')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Residency Road Pocket').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('2 lanes')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/search lane/i);
    await user.type(searchInput, 'Residency');
    await waitFor(() => {
      expect(screen.getByText('1 lane')).toBeInTheDocument();
    });
    expect(screen.getAllByText('Residency Road Pocket').length).toBeGreaterThanOrEqual(1);
  });

  it('keeps stale availability non-live in ZoneDetail and disables server-only CheckIn & Submission forms offline', async () => {
    setNavigatorOnline(false);

    const staleZone = {
      id: 'z-1',
      name: 'Dharampeth Civic Lane',
      area: 'Dharampeth',
      latitude: 21.14,
      longitude: 79.06,
      capacity_2w: 25,
      capacity_4w: 8,
      allowed_from: '09:00',
      allowed_to: '21:00',
      verification_status: 'approved',
      is_active: true,
    };
    const staleItem = scoreZone(staleZone, {
      status: {
        latest_status: 'available',
        latest_report_at: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
        recent_reports: 2,
      },
    });

    renderWithProviders(
      <>
        <ZoneDetail item={staleItem} onBack={() => {}} vehicle="2w" standalone />
        <ParkingSubmissionForm userId="driver-1" onSaved={() => {}} />
      </>,
    );

    expect(await screen.findByText(/showing cached parking details/i)).toBeInTheDocument();
    expect(screen.getByText(/check-in and check-out require a live internet connection/i)).toBeInTheDocument();
    expect(screen.getByText(/submitting or editing lanes requires an internet connection/i)).toBeInTheDocument();
  });
});
