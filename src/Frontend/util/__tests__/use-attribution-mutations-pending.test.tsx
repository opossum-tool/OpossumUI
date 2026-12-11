// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
} from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';

import { backend } from '../backendClient';
import { useAreAttributionMutationsPending } from '../use-attribution-mutations-pending';

describe('useAreAttributionMutationsPending', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
  });

  function wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  }

  it('reports no pending mutations initially', () => {
    const { result } = renderHook(() => useAreAttributionMutationsPending(), {
      wrapper,
    });
    expect(result.current).toBe(false);
  });

  it('is true while a backend attribution mutation is pending and false afterwards', async () => {
    const backendCall =
      Promise.withResolvers<
        Awaited<ReturnType<typeof window.electronAPI.api>>
      >();
    vi.mocked(window.electronAPI.api).mockReturnValue(backendCall.promise);
    const { result: guard } = renderHook(
      () => useAreAttributionMutationsPending(),
      { wrapper },
    );
    const { result: mutation } = renderHook(
      () => backend.resolveAttributions.useMutation(),
      { wrapper },
    );

    act(() => {
      mutation.current.mutate({
        selection: { mode: 'explicit', attributionUuids: [] },
      });
    });
    await waitFor(() => expect(mutation.current.isPending).toBe(true));
    expect(guard.current).toBe(true);

    backendCall.resolve({
      invalidates: [],
      result: { focusedAttributionOutcome: { status: 'unchanged' } },
    });
    await waitFor(() => expect(guard.current).toBe(false));
  });

  it('ignores a pending updateRootBaseURL mutation', async () => {
    vi.mocked(window.electronAPI.api).mockReturnValue(
      new Promise(() => undefined),
    );
    const { result: guard } = renderHook(
      () => useAreAttributionMutationsPending(),
      { wrapper },
    );
    const { result: mutation } = renderHook(
      () => backend.updateRootBaseURL.useMutation(),
      { wrapper },
    );

    act(() => {
      mutation.current.mutate({ baseURL: 'https://example.com' });
    });
    await waitFor(() => expect(mutation.current.isPending).toBe(true));
    expect(guard.current).toBe(false);
  });

  it('ignores a pending frontend-local mutation without a backend key', async () => {
    const { result: guard } = renderHook(
      () => useAreAttributionMutationsPending(),
      { wrapper },
    );
    const { result: mutation } = renderHook(
      () =>
        useMutation({
          mutationFn: () => new Promise(() => undefined),
        }),
      { wrapper },
    );

    act(() => {
      mutation.current.mutate(undefined);
    });
    await waitFor(() => expect(mutation.current.isPending).toBe(true));
    expect(guard.current).toBe(false);
  });
});
