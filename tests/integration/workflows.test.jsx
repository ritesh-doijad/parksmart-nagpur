import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import i18n from '../../src/i18n';
import ParkingSubmissionForm from '../../src/components/forms/ParkingSubmissionForm';
import CheckInPanel from '../../src/components/parking/CheckInPanel';
import ExplorePage from '../../src/pages/guest/ExplorePage';
import { MockAuthProvider } from '../../src/context/AuthContext';
import { ToastProvider } from '../../src/context/ToastContext';

vi.mock('../../src/services/parkingService', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    fetchOpenSession: vi.fn().mockResolvedValue(null),
    fetchPublicZones: vi.fn().mockResolvedValue([]),
    fetchZoneStatus: vi.fn().mockResolvedValue({}),
    subscribeToZoneChanges: vi.fn(() => () => {}),
    logSearchEvent: vi.fn(),
  };
});

const BASE_SUBMISSION = {
  id: 'sub-1',
  lane_name: 'Sitabuldi East Lane',
  area: 'Sitabuldi',
  latitude: 21.1458,
  longitude: 79.0882,
  capacity_2w: 12,
  capacity_4w: 4,
  restrictions: '',
  road_notes: '',
  observations: '',
  photo_paths: ['u1/existing-1.jpg'],
  status: 'pending',
};

function makeValidPngFile(name = 'photo.png') {
  // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const file = new File([bytes], name, { type: 'image/png' });
  file.arrayBuffer = async () => bytes.buffer;
  return file;
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
});

describe('Contributor photo state regression (ParkingSubmissionForm)', () => {
  it('converts newly uploaded photos to existing on save so a second edit does not re-upload or delete them', async () => {
    const user = userEvent.setup();
    const updateFn = vi
      .fn()
      .mockResolvedValueOnce({ id: 'sub-1', status: 'pending', photo_paths: ['u1/existing-1.jpg', 'u1/new-2.png'] })
      .mockResolvedValueOnce({ id: 'sub-1', status: 'pending', photo_paths: ['u1/existing-1.jpg', 'u1/new-2.png'] });

    render(
      <MemoryRouter>
        <ToastProvider>
          <ParkingSubmissionForm userId="u1" submission={BASE_SUBMISSION} updateFn={updateFn} onSaved={vi.fn()} />
        </ToastProvider>
      </MemoryRouter>,
    );

    const fileInput = document.querySelector('input[type="file"]:not([capture])');
    const file = makeValidPngFile('lane-2.png');
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => expect(screen.getAllByRole('button', { name: /Remove photo/i })).toHaveLength(2));

    // First save
    await user.click(screen.getByRole('button', { name: 'Send update' }));
    await waitFor(() => expect(updateFn).toHaveBeenCalledTimes(1));

    const firstCall = updateFn.mock.calls[0];
    expect(firstCall[2].photos.map((p) => p.kind)).toEqual(['existing', 'new']);
    expect(firstCall[3]).toEqual(['u1/existing-1.jpg']);

    // Second save WITHOUT unmounting/refreshing: photo 2 must now be 'existing'
    await user.click(screen.getByRole('button', { name: 'Send update' }));
    await waitFor(() => expect(updateFn).toHaveBeenCalledTimes(2));

    const secondCall = updateFn.mock.calls[1];
    expect(secondCall[2].photos).toEqual([
      { kind: 'existing', path: 'u1/existing-1.jpg' },
      { kind: 'existing', path: 'u1/new-2.png' },
    ]);
    expect(secondCall[3]).toEqual(['u1/existing-1.jpg', 'u1/new-2.png']);
  });

  it('preserves unsaved new photo state when updateFn fails', async () => {
    const user = userEvent.setup();
    const updateFn = vi.fn().mockRejectedValueOnce(new Error('network_error'));

    render(
      <MemoryRouter>
        <ToastProvider>
          <ParkingSubmissionForm userId="u1" submission={BASE_SUBMISSION} updateFn={updateFn} onSaved={vi.fn()} />
        </ToastProvider>
      </MemoryRouter>,
    );

    const fileInput = document.querySelector('input[type="file"]:not([capture])');
    fireEvent.change(fileInput, { target: { files: [makeValidPngFile('fail.png')] } });
    await waitFor(() => expect(screen.getAllByRole('button', { name: /Remove photo/i })).toHaveLength(2));

    await user.click(screen.getByRole('button', { name: 'Send update' }));
    await waitFor(() => expect(updateFn).toHaveBeenCalledTimes(1));

    // Retry should still send the new photo as 'new'
    updateFn.mockResolvedValueOnce({ id: 'sub-1', status: 'pending', photo_paths: ['u1/existing-1.jpg', 'u1/retry.png'] });
    await user.click(screen.getByRole('button', { name: 'Send update' }));
    await waitFor(() => expect(updateFn).toHaveBeenCalledTimes(2));
    expect(updateFn.mock.calls[1][2].photos.map((p) => p.kind)).toEqual(['existing', 'new']);
  });

  it('allows explicit photo removal without deleting remaining photos', async () => {
    const user = userEvent.setup();
    const updateFn = vi.fn().mockResolvedValueOnce({ id: 'sub-1', status: 'pending', photo_paths: [] });

    render(
      <MemoryRouter>
        <ToastProvider>
          <ParkingSubmissionForm
            userId="u1"
            submission={{ ...BASE_SUBMISSION, photo_paths: ['u1/p1.jpg', 'u1/p2.jpg'] }}
            updateFn={updateFn}
            onSaved={vi.fn()}
          />
        </ToastProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Remove photo 1' }));
    await user.click(screen.getByRole('button', { name: 'Send update' }));
    await waitFor(() => expect(updateFn).toHaveBeenCalledTimes(1));
    expect(updateFn.mock.calls[0][2].photos).toEqual([{ kind: 'existing', path: 'u1/p2.jpg' }]);
    expect(updateFn.mock.calls[0][3]).toEqual(['u1/p1.jpg', 'u1/p2.jpg']);
  });
});

describe('Driver vehicle preference sync regression', () => {
  const zone = { id: 'z1', name: 'Test Lane', capacity_2w: 10, capacity_4w: 5 };
  const item = { usable: true };

  it('syncs CheckInPanel vehicle when profile loads asynchronously with 4w preference', async () => {
    const { rerender } = render(
      <MemoryRouter>
        <ToastProvider>
          <MockAuthProvider value={{ user: { id: 'u1' }, role: 'driver', profile: null }}>
            <CheckInPanel zone={zone} item={item} />
          </MockAuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('radio', { name: '2W' })).toHaveAttribute('aria-checked', 'true');

    rerender(
      <MemoryRouter>
        <ToastProvider>
          <MockAuthProvider value={{ user: { id: 'u1' }, role: 'driver', profile: { id: 'u1', preferred_vehicle: '4w' } }}>
            <CheckInPanel zone={zone} item={item} />
          </MockAuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByRole('radio', { name: '4W' })).toHaveAttribute('aria-checked', 'true'));
  });

  it('does not override a manual vehicle selection when profile loads late, but resets on account switch', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <MemoryRouter>
        <ToastProvider>
          <MockAuthProvider value={{ user: { id: 'u1' }, role: 'driver', profile: null }}>
            <CheckInPanel zone={zone} item={item} />
          </MockAuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('radio', { name: '4W' }));
    expect(screen.getByRole('radio', { name: '4W' })).toHaveAttribute('aria-checked', 'true');

    // Late profile with '2w' must NOT override manual '4w'
    rerender(
      <MemoryRouter>
        <ToastProvider>
          <MockAuthProvider value={{ user: { id: 'u1' }, role: 'driver', profile: { id: 'u1', preferred_vehicle: '2w' } }}>
            <CheckInPanel zone={zone} item={item} />
          </MockAuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );
    expect(screen.getByRole('radio', { name: '4W' })).toHaveAttribute('aria-checked', 'true');

    // Switching to another account resets manual flag and applies new user's preference
    rerender(
      <MemoryRouter>
        <ToastProvider>
          <MockAuthProvider value={{ user: { id: 'u2' }, role: 'driver', profile: { id: 'u2', preferred_vehicle: '2w' } }}>
            <CheckInPanel zone={zone} item={item} />
          </MockAuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByRole('radio', { name: '2W' })).toHaveAttribute('aria-checked', 'true'));
  });

  it('syncs ExplorePage vehicle filter when profile loads asynchronously', async () => {
    localStorage.setItem('parksmart.lang', 'en');
    const { rerender } = render(
      <MemoryRouter>
        <ToastProvider>
          <MockAuthProvider value={{ configured: false, user: { id: 'u1' }, role: 'driver', profile: null }}>
            <ExplorePage />
          </MockAuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('radio', { name: '2W' })).toHaveAttribute('aria-checked', 'true');

    rerender(
      <MemoryRouter>
        <ToastProvider>
          <MockAuthProvider value={{ configured: false, user: { id: 'u1' }, role: 'driver', profile: { id: 'u1', preferred_vehicle: '4w' } }}>
            <ExplorePage />
          </MockAuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByRole('radio', { name: '4W' })).toHaveAttribute('aria-checked', 'true'));
  });
});
