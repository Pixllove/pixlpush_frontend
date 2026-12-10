'use client';

import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { isPermanentAuthError } from '@/lib/auth/client';

const isRetryable = (error: unknown) => {
  if (isPermanentAuthError(error)) return false;
  const status = (error as { status?: number })?.status;
  return status === undefined || status === 0 || status === 408 || status === 429 || status >= 500;
};

export function QueryProvider({ children }: { children: React.ReactNode }) {
  // Created in state so each browser session gets exactly one client, and it is
  // never shared across requests during SSR.
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Only failures that can succeed on a second try are retried: network errors, 408, 429 and 5xx,
            // with exponential backoff (1 s, 2 s; React Query's default delay). A 4xx answer is final.
            retry: (failureCount, error) => failureCount < 2 && isRetryable(error),
            // Data is fresh for 5 minutes: leaving a page and coming back shows the cache at once and asks
            // the server again only after that. Anything an action changes is invalidated by that action.
            staleTime: 5 * 60_000,
            // Visited pages stay in memory for 30 minutes, so going back never starts from a spinner.
            gcTime: 30 * 60_000,
            // Switching browser tabs does not refetch every list; the session check opts in itself
            // (hooks/auth/use-current-user.ts), so a revoked session still surfaces on return.
            refetchOnWindowFocus: false,
          },
          mutations: { retry: false },
        },
      }),
  );

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
