'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { PixlPush, PixlPushProvider } from '@pixlpush/web/react';
import { useCurrentUser } from '@/hooks/auth/use-current-user';
import { isPermanentAuthError } from '@/lib/auth/client';
import { cookieYesAnalytics, hasSecretQuery, withoutStripeSecret } from '@/lib/analytics/pixlpush';

const sdkKey = process.env.NEXT_PUBLIC_PIXLPUSH_SDK_KEY;

/** Starts PixlPush once, follows the signed-in account, and asks signed-in users for notification permission on each page load. */
export default function PixlPushClient() {
  const pathname = usePathname();
  const [ready, setReady] = useState(false);

  // page_viewed records the full URL, so the SDK waits until a one-time link (reset, invitation, OAuth) is left.
  useEffect(() => {
    if (ready || !sdkKey) return;
    const clean = withoutStripeSecret(window.location.href);
    if (clean !== window.location.href) window.history.replaceState(window.history.state, '', clean);
    if (!hasSecretQuery(window.location.search)) setReady(true);
  }, [ready, pathname]);

  if (!ready || !sdkKey) return null;
  return (
    <PixlPushProvider
      config={{
        sdkKey,
        projectId: process.env.NEXT_PUBLIC_PIXLPUSH_PROJECT_ID || undefined,
        debug: process.env.NODE_ENV !== 'production',
      }}
    >
      <PixlPushSync />
    </PixlPushProvider>
  );
}

function PixlPushSync() {
  usePathname(); // re-reads the account after each navigation: logout clears the query cache
  const { account, error } = useCurrentUser();
  const signedOut = !account && (error as { status?: number } | null)?.status === 401 && isPermanentAuthError(error);

  useEffect(() => {
    // account.id is the account's own cuid. No emailConsent: signing in is not a consent signal.
    if (account) void PixlPush.identify({ externalUserId: account.id, email: account.email, name: account.name ?? undefined, accountStatus: account.status });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.id, account?.status]);

  // A session that ended without the sign-out button (expired, cookies cleared).
  useEffect(() => {
    if (!signedOut) return;
    let cancelled = false;
    void PixlPush.flush().then(() => {
      if (!cancelled && PixlPush.getStatus().externalUserId) void PixlPush.reset();
    });
    return () => { cancelled = true; };
  }, [signedOut]);

  useEffect(() => {
    const forward = (analytics: boolean | null) => { if (analytics !== null) void PixlPush.setConsent({ analytics }); };
    forward(cookieYesAnalytics(document.cookie));
    const onConsent = (event: Event) => {
      const detail = (event as CustomEvent<{ accepted?: string[]; rejected?: string[] } | undefined>).detail;
      if (detail?.accepted?.includes('analytics')) forward(true);
      else if (detail?.rejected?.includes('analytics')) forward(false);
    };
    document.addEventListener('cookieyes_consent_update', onConsent);
    return () => document.removeEventListener('cookieyes_consent_update', onConsent);
  }, []);

  // The browser's own Allow popup, for signed-in users, until it is answered. Chromium shows it on load; Safari and Firefox
  // ignore prompts without a user action, so there it opens on the visitor's first click.
  useEffect(() => {
    if (!account || PixlPush.getPushPermission() !== 'default') return;
    const ask = () => { void PixlPush.requestPushPermission(); };
    if ('userAgentData' in navigator) return ask();
    document.addEventListener('click', ask, { once: true, capture: true });
    return () => document.removeEventListener('click', ask, { capture: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.id]);

  return null;
}
