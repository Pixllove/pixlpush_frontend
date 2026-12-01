'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { authApi } from '@/lib/auth/api';
import type { ApiError } from '@/types/auth';
import { analyticsErrorCategory, trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { resetPixlPushIdentity } from '@/lib/analytics/pixlpush';

export function useLogout({ redirectTo = '/login', source = 'account_menu' }: { redirectTo?: string; source?: string } = {}) {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation<{ message: string }, ApiError, void>({
    mutationFn: async () => {
      trackNamedWebsiteEvent('sign_out_started', { source });
      try {
        const result = await authApi.logout();
        await resetPixlPushIdentity();
        trackNamedWebsiteEvent('sign_out_succeeded', { source });
        return result;
      } catch (error) {
        trackNamedWebsiteEvent('sign_out_failed', { source, error_category: analyticsErrorCategory(error) });
        throw error;
      }
    },
    onSettled: async () => {
      // Cancel first: an in-flight /me must not land after logout and repaint
      // the UI as authenticated.
      await queryClient.cancelQueries();
      // Everything, not just the auth keys: the next account to sign in on this
      // tab must not be shown the previous one's projects and users.
      queryClient.clear();
      router.replace(redirectTo);
      // Drops any cached RSC payload rendered for the signed-in user.
      router.refresh();
    },
  });
}
