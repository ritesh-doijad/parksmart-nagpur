import { describe, it, expect, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useNotifications } from '../../src/hooks/useNotifications';

const SAMPLE = [
  { id: 'n1', kind: 'welcome', params: {}, link: '/', read_at: null, created_at: '2026-01-01T00:00:00Z' },
  { id: 'n2', kind: 'submission_status', params: { status: 'approved', lane: 'Test' }, link: '/', read_at: '2026-01-01T01:00:00Z', created_at: '2026-01-01T00:00:00Z' },
];

describe('useNotifications hook', () => {
  it('loads notifications, computes unreadCount, and supports optimistic markRead with rollback on error', async () => {
    const fetchFn = vi.fn(async () => SAMPLE);
    const markReadFn = vi.fn().mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({});

    const { result } = renderHook(() =>
      useNotifications('u1', {
        fetchFn,
        markReadFn,
        deleteFn: vi.fn(),
        subscribeFn: () => () => {},
      }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.unreadCount).toBe(1);

    // Failed markRead rolls back unreadCount to 1
    await expect(
      act(async () => {
        await result.current.markRead('n1');
      }),
    ).rejects.toThrow('network');
    expect(result.current.unreadCount).toBe(1);

    // Successful markRead updates unreadCount to 0
    await act(async () => {
      await result.current.markRead('n1');
    });
    expect(result.current.unreadCount).toBe(0);
  });

  it('optimistically deletes a notification and rolls back on failure', async () => {
    const fetchFn = vi.fn(async () => SAMPLE);
    const deleteFn = vi.fn().mockRejectedValueOnce(new Error('forbidden')).mockResolvedValueOnce({});

    const { result } = renderHook(() =>
      useNotifications('u1', {
        fetchFn,
        markReadFn: vi.fn(),
        deleteFn,
        subscribeFn: () => () => {},
      }),
    );

    await waitFor(() => expect(result.current.items).toHaveLength(2));

    await expect(
      act(async () => {
        await result.current.removeNotification('n1');
      }),
    ).rejects.toThrow('forbidden');
    expect(result.current.items).toHaveLength(2);

    await act(async () => {
      await result.current.removeNotification('n1');
    });
    expect(result.current.items).toHaveLength(1);
  });
});
