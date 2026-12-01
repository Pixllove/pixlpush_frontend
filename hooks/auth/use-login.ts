'use client';

import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { authApi, authKeys } from '@/lib/auth/api';
import { projectKeys } from '@/lib/projects/api';
import type { Account, ApiError, LoginResult } from '@/types/auth';
import type { LoginInput } from '@/schemas/auth.schema';
import { trackPixlPushEvent } from '@/lib/analytics/pixlpush';

/**
 * A session that ended without a logout (expired, cookies cleared) can leave
 * the previous account's projects cached, so they are dropped before the new
 * user is loaded.
 */
async function startSession(queryClient: QueryClient): Promise<void> {
  queryClient.removeQueries({ queryKey: projectKeys.all });
  await queryClient.invalidateQueries({ queryKey: authKeys.all });
}

export function useLogin() {
  const queryClient = useQueryClient();

  return useMutation<LoginResult, ApiError, LoginInput>({
    mutationFn: authApi.login,
    onSuccess: async (result) => {
      if (!result.mfaRequired) trackPixlPushEvent('login_completed', { method: 'email' });
      // The session cookie is now set; pull the real user from the server
      // rather than trusting the login response as cache state.
      await startSession(queryClient);
    },
  });
}

export function useGoogleLogin() {
  const queryClient = useQueryClient();

  return useMutation<LoginResult, ApiError, string>({
    mutationFn: authApi.loginWithGoogle,
    onSuccess: (result) => {
      if (!result.mfaRequired) trackPixlPushEvent('login_completed', { method: 'google' });
      return startSession(queryClient);
    },
  });
}
